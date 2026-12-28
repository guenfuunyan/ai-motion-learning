import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, Post, User } from '@prisma/client';
import { ResponseCode } from '../enums/response-code.enum';
import { IPostQuery, IPostCommand, PostResponse } from './posts.interfaces.ts';
import { ApiException } from '../common/exceptions/api.exception.ts';
import { ConfigService } from '@nestjs/config';
import { isAdminPhone } from '../common/guards/admin.guard.ts';

import { MediaService } from './media.service';
import { EventsGateway, type PostUpdateType } from '../events/events.gateway.ts';
import { SearchService } from '../search/search.service.ts';
import 'multer';
import { GRADING_STATUS, resolveGradingMode } from '../grading/grading-mode.ts';
import { notifyServerGradingResult } from '../grading/grading-notification.ts';
import { saveGradingReport, type SideReport } from '../grading/grading-report.ts';
import { randomUUID } from 'node:crypto';
import { assertPostWordLimit, courseHashtag, exerciseHashtag, withLeadingTags } from './post-text.ts';

// Fixed UUID of the system bot user seeded via migration.
// This account is the author of all auto-generated score comments.
import { SYSTEM_BOT_USER_ID } from '../common/constants/system-bot.ts';

function betweenAccounts(first: string, second: string): Prisma.BlockWhereInput {
    return { OR: [{ blockerId: first, blockedId: second }, { blockerId: second, blockedId: first }] };
}

function visibleTextComments(viewerId?: string): Prisma.CommentWhereInput {
    return {
        authorId: { not: SYSTEM_BOT_USER_ID },
        ...(viewerId && { author: {
            blocks: { none: { blockedId: viewerId } },
            blockedBy: { none: { blockerId: viewerId } },
        } }),
    };
}

const MAX_COMMENT_LENGTH = 500;

// Sửa/xóa bài: chủ bài, hoặc GV của khóa với bài của HV nộp vào khóa đó (HV luôn có courseId = id GV).
function canManagePost(
    post: { ownerId: string; courseId: string | null; isLocked: boolean },
    user?: { id: string; role: string },
): boolean {
    return (
        !!user &&
        !post.isLocked &&
        (post.ownerId === user.id || (user.role === 'GV' && post.courseId === user.id))
    );
}

interface PostWithThumbs {
    leftVideoThumb?: string | null;
    rightVideoThumb?: string | null;
}

/** Video thuộc góc nào, để client biết bài mẫu có những góc nào (mảng `video` chỉ có url). */
function videoSide(
    post: { leftVideo: string | null; rightVideo: string | null },
    url: string,
): 'left' | 'right' | undefined {
    return url === post.leftVideo ? 'left' : url === post.rightVideo ? 'right' : undefined;
}

/**
 * Bài nộp phải có đúng các góc của bài mẫu: mẫu có hai video thì nộp đủ hai,
 * mẫu chỉ có một góc thì chỉ nộp góc đó và để trống góc kia.
 */
function assertSubmissionMatchesExercise(
    exercise: { leftVideo: string | null; rightVideo: string | null },
    hasLeft: boolean,
    hasRight: boolean,
): void {
    const needLeft = Boolean(exercise.leftVideo);
    const needRight = Boolean(exercise.rightVideo);
    if ((!needLeft && !needRight) || (needLeft === hasLeft && needRight === hasRight)) {
        return;
    }
    const required =
        needLeft && needRight
            ? 'Bài mẫu có hai video (góc trái và góc phải), bạn phải nộp đủ cả hai video.'
            : needLeft
              ? 'Bài mẫu chỉ có video góc trái, bạn chỉ nộp video góc trái và để trống góc phải.'
              : 'Bài mẫu chỉ có video góc phải, bạn chỉ nộp video góc phải và để trống góc trái.';
    throw new ApiException(ResponseCode.INVALID_PARAMETER_VALUE, required);
}

@Injectable()
export class PostsService implements IPostQuery, IPostCommand, OnModuleInit {
    private readonly logger = new Logger(PostsService.name);
    private readonly activeGradingPosts = new Set<string>();
    constructor(
        private prisma: PrismaService,
        private mediaService: MediaService,
        private eventsGateway: EventsGateway,
        private searchService: SearchService,
        @Optional() private readonly configService?: ConfigService,
    ) {}

    async addPost(
        token: string,
        left_video?: Express.Multer.File,
        right_video?: Express.Multer.File,
        described?: string,
        device_slave?: string,
        course_id?: string,
        exercise_id?: string,
        device_master?: string,
    ) {
        // Validate token - get user from token
        const user = await this.prisma.user.findFirst({
            where: { token },
        });

        if (!user) {
            throw new ApiException(ResponseCode.TOKEN_INVALID, 'Token is invalid');
        }

        // Check if user account is active
        if (user.status !== 'ACTIVE') {
            throw new ApiException(ResponseCode.ACCOUNT_LOCKED, 'Account is locked');
        }

        // Cho phép đăng 1 video (trái hoặc phải) hoặc cả hai, nhưng phải có ít nhất 1 video
        if (!left_video && !right_video) {
            throw new ApiException(
                ResponseCode.MISSING_PARAMETER,
                'At least one of left_video or right_video is required',
            );
        }

        assertPostWordLimit(described);

        const gradingMode = resolveGradingMode(
            this.configService?.get<string>('GRADING_MODE') ?? process.env.GRADING_MODE,
        );

        // GV: bài mới chính là bài tập nên id sinh trước để gắn hashtag bài tập. HV: theo bài tập đang nộp.
        const postId = randomUUID();
        let leadingTags = [courseHashtag(user.id), exerciseHashtag(postId)];

        if (user.role === 'HV') {
            // If student is posting, exercise_id and course_id are mandatory (NN: X)
            if (!exercise_id || !course_id) {
                throw new ApiException(
                    ResponseCode.MISSING_PARAMETER,
                    'exercise_id and course_id are required for students',
                );
            }

            // Check if the exercise post exists
            const exercisePost = await this.prisma.post.findUnique({
                where: { id: exercise_id },
                include: { owner: true },
            });

            if (!exercisePost) {
                throw new ApiException(ResponseCode.POST_NOT_FOUND, 'Exercise post not found');
            }

            if (exercisePost.owner.role !== 'GV') {
                throw new ApiException(
                    ResponseCode.INVALID_PARAMETER_VALUE,
                    'Students can only submit assignments to teacher posts',
                );
            }

            // Requirement states: course_id must match teacher's ID (the owner of the exercise post)
            if (course_id !== exercisePost.ownerId) {
                throw new ApiException(
                    ResponseCode.INVALID_PARAMETER_VALUE,
                    'course_id must match the owner of the exercise post',
                );
            }
            if (exercisePost.isLocked || exercisePost.owner.status === 'LOCKED' ||
                await this.prisma.block.findFirst({ where: betweenAccounts(user.id, exercisePost.ownerId) })) {
                throw new ApiException(ResponseCode.NOT_ACCESS, 'Not access');
            }
            const enrollment = await this.prisma.enrollment.findUnique({
                where: { studentId_teacherId: { studentId: user.id, teacherId: exercisePost.ownerId } },
            });
            if (!enrollment) {
                throw new ApiException(ResponseCode.NOT_ACCESS, 'Student is not enrolled in this course');
            }
            assertSubmissionMatchesExercise(exercisePost, !!left_video, !!right_video);
            leadingTags = [courseHashtag(exercisePost.ownerId), exerciseHashtag(exercise_id)];
        }

        // Upload videos to media server
        let leftVideoUrl = '';
        let rightVideoUrl = '';
        let leftVideoThumbUrl = '';
        let rightVideoThumbUrl = '';

        if (left_video) {
            leftVideoUrl = await this.mediaService.uploadFile(left_video);
            try {
                leftVideoThumbUrl = await this.mediaService.generateAndUploadThumbnail(
                    left_video,
                    leftVideoUrl,
                );
            } catch (err) {
                console.error('Failed to generate thumbnail for left video:', err);
            }
        }
        if (right_video) {
            rightVideoUrl = await this.mediaService.uploadFile(right_video);
            try {
                rightVideoThumbUrl = await this.mediaService.generateAndUploadThumbnail(
                    right_video,
                    rightVideoUrl,
                );
            } catch (err) {
                console.error('Failed to generate thumbnail for right video:', err);
            }
        }

        // Create media array with video URLs
        const media: string[] = [];
        if (leftVideoUrl) {
            media.push(leftVideoUrl);
        }
        if (rightVideoUrl) {
            media.push(rightVideoUrl);
        }

        const content = withLeadingTags(described || '', leadingTags);
        const extractedHashtags = (content.match(/#[\p{L}\p{N}_]+/gu) || []).map((t: string) =>
            t.toLowerCase(),
        );
        const uniqueHashtags = Array.from(new Set(extractedHashtags));

        // Create the post
        const post = await this.prisma.post.create({
            data: {
                id: postId,
                ownerId: user.id,
                content,
                media,
                hashtags: uniqueHashtags,
                courseId: course_id || null,
                exerciseId: exercise_id || null,
                deviceMaster: device_master || null,
                deviceSlave: device_slave || null,
                leftVideo: leftVideoUrl || null,
                rightVideo: rightVideoUrl || null,
                leftVideoThumb: leftVideoThumbUrl || null,
                rightVideoThumb: rightVideoThumbUrl || null,
                gradingStatus:
                    user.role === 'HV' && exercise_id
                        ? gradingMode === 'server'
                            ? GRADING_STATUS.GRADING
                            : GRADING_STATUS.PENDING
                        : GRADING_STATUS.NONE,
            },
        });

        await this.searchService.indexPost(post);

        // Bài nộp của HV: chế độ server chấm ngay trên media-grading-server,
        // chế độ client báo cho phần mềm PC của HV tải video về chấm.
        if (user.role === 'HV' && post.exerciseId) {
            if (gradingMode === 'server') {
                this.triggerPoseGrading(post.id).catch((err) => {
                    console.error('[PoseGrade] Background grading initialization failed:', err);
                });
            } else {
                this.eventsGateway?.sendToUser(user.id, 'grading_task', {
                    post_id: post.id,
                    exercise_id: post.exerciseId,
                });
            }
        }

        if (user.role === 'GV') {
            try {
                const enrollments = await this.prisma.enrollment.findMany({
                    where: { teacherId: user.id },
                    include: { student: { include: { pushSetting: true } } },
                });

                const notificationsToCreate: {
                    userId: string;
                    actorId: string;
                    type: string;
                    objectId: string;
                    title: string;
                    avatar: string | null;
                    groupType: number;
                    isRead: boolean;
                }[] = [];

                for (const enrollment of enrollments) {
                    const student = enrollment.student;
                    let pushSetting = student.pushSetting;
                    if (!pushSetting) {
                        // Use upsert to avoid Unique constraint violation on concurrent requests
                        pushSetting = await this.prisma.pushSetting.upsert({
                            where: { userId: student.id },
                            update: {},
                            create: { userId: student.id },
                        });
                    }
                    const canSend =
                        pushSetting && pushSetting.notificationOn === 1 && pushSetting.video === 1;

                    if (canSend) {
                        const title = exercise_id
                            ? `${user.username || 'Giảng viên'} đã đăng bài tập mới`
                            : `${user.username || 'Giảng viên'} có bài đăng mới`;

                        notificationsToCreate.push({
                            userId: student.id,
                            actorId: user.id,
                            type: 'new_post',
                            objectId: post.id,
                            title,
                            avatar: user.avatar,
                            groupType: 1,
                            isRead: false,
                        });
                    }
                }

                if (notificationsToCreate.length > 0) {
                    await Promise.all(
                        notificationsToCreate.map(async (n) => {
                            try {
                                const notification = await this.prisma.notification.create({
                                    data: n,
                                });
                                this.eventsGateway.sendPushNotification(n.userId, {
                                    type: notification.type,
                                    object_id: notification.objectId,
                                    title: notification.title,
                                    notificationId: notification.id,
                                    created: notification.createdAt.toISOString(),
                                    avatar: notification.avatar,
                                    group: notification.groupType.toString(),
                                    read: '0',
                                });
                            } catch {
                                this.logger.warn(`Could not create or publish new-post notification for ${post.id}`);
                            }
                        }),
                    );
                }
            } catch (error) {
                console.error('Lỗi khi xử lý notification cho GV', error);
            }
        }

        return {
            id: post.id,
        };
    }

    async editPost(
        token: string,
        postId: string,
        described?: string,
        video_indices?: string,
        left_video?: Express.Multer.File,
        right_video?: Express.Multer.File,
    ) {
        // 1. Validate token - get user
        const user = await this.prisma.user.findFirst({
            where: { token },
        });

        if (!user) {
            throw new ApiException(ResponseCode.TOKEN_INVALID, 'Token is invalid');
        }

        // 2. Check if user account is active
        if (user.status !== 'ACTIVE') {
            throw new ApiException(ResponseCode.ACCOUNT_LOCKED, 'Account is locked');
        }

        // 4. Get the post
        const post = await this.prisma.post.findUnique({
            where: { id: postId },
        });

        if (!post) {
            throw new ApiException(ResponseCode.POST_NOT_FOUND, 'Post not found');
        }

        // 5. Chủ bài, hoặc GV của khóa với bài nộp của HV trong khóa mình (HV chỉ sửa bài của mình).
        if (!canManagePost({ ...post, isLocked: false }, user)) {
            throw new ApiException(ResponseCode.NOT_ACCESS, 'You do not own this post');
        }
        if (post.isLocked) {
            throw new ApiException(ResponseCode.NOT_ACCESS, 'Not access');
        }

        // 6. Đổi video của bài mẫu đã có HV nộp thì điểm cũ sai theo: chặn. Sửa mô tả thì vẫn được.
        // (A student submission is a Post with exerciseId pointing to this post)
        if (video_indices || left_video || right_video) {
            const submissionCount = await this.prisma.post.count({
                where: { exerciseId: postId },
            });
            if (submissionCount > 0) {
                throw new ApiException(
                    ResponseCode.ACTION_DONE_PREVIOUSLY,
                    'Cannot edit post as students have already submitted',
                );
            }
        }

        // Bài nộp chỉ được đổi video ở các góc mà bài mẫu có.
        if (post.exerciseId && (left_video || right_video)) {
            const exercise = await this.prisma.post.findUnique({ where: { id: post.exerciseId } });
            if (exercise && (exercise.leftVideo || exercise.rightVideo)) {
                assertSubmissionMatchesExercise(
                    exercise,
                    left_video ? true : !!exercise.leftVideo,
                    right_video ? true : !!exercise.rightVideo,
                );
            }
        }

        // 7. Parse video_indices to determine which videos to delete
        const videosToDelete: string[] = [];

        if (video_indices) {
            const indices = video_indices.split(',').map((s) => s.trim().toLowerCase());

            for (const index of indices) {
                if (index === 'l' || index === 'left') {
                    videosToDelete.push('left');
                } else if (index === 'r' || index === 'right') {
                    videosToDelete.push('right');
                } else if (index === 'all' || index === 'lr') {
                    videosToDelete.push('left');
                    videosToDelete.push('right');
                } else if (index === '0' || index === '1') {
                    const idx = parseInt(index, 10);
                    if (post.media && post.media[idx]) {
                        const url = post.media[idx];
                        if (url === post.leftVideo) {
                            videosToDelete.push('left');
                        } else if (url === post.rightVideo) {
                            videosToDelete.push('right');
                        }
                    }
                }
            }
        }

        // 8. Validate video replacement logic (TC 6, 7, 8)
        const hasLeftVideoToDelete = videosToDelete.includes('left');
        const hasRightVideoToDelete = videosToDelete.includes('right');
        const hasLeftVideoToAdd = !!left_video;
        const hasRightVideoToAdd = !!right_video;
        const videosChanged = hasLeftVideoToAdd || hasRightVideoToAdd || videosToDelete.length > 0;
        if (post.exerciseId && videosChanged &&
            (post.gradingStatus === GRADING_STATUS.GRADING || this.activeGradingPosts.has(postId))) {
            throw new ApiException(ResponseCode.ACTION_DONE_PREVIOUSLY, 'Wait until grading finishes before replacing the video');
        }

        // TC 6 & 7: If deleting video, must have replacement
        if (hasLeftVideoToDelete && !hasLeftVideoToAdd) {
            throw new ApiException(
                ResponseCode.INVALID_PARAMETER_VALUE,
                'Must provide replacement video for deleted left video',
            );
        }
        if (hasRightVideoToDelete && !hasRightVideoToAdd) {
            throw new ApiException(
                ResponseCode.INVALID_PARAMETER_VALUE,
                'Must provide replacement video for deleted right video',
            );
        }

        // 9. Build the updated media array
        let finalLeftVideo = post.leftVideo;
        let finalRightVideo = post.rightVideo;

        let leftVideoThumbUrl = (post as unknown as PostWithThumbs).leftVideoThumb;
        let rightVideoThumbUrl = (post as unknown as PostWithThumbs).rightVideoThumb;

        if (hasLeftVideoToAdd) {
            const url = await this.mediaService.uploadFile(left_video);
            finalLeftVideo = url;
            try {
                leftVideoThumbUrl = await this.mediaService.generateAndUploadThumbnail(
                    left_video,
                    url,
                );
            } catch (err) {
                console.error('Failed to generate left video thumb on edit:', err);
                leftVideoThumbUrl = null;
            }
        } else if (hasLeftVideoToDelete) {
            finalLeftVideo = null;
            leftVideoThumbUrl = null;
        }

        if (hasRightVideoToAdd) {
            const url = await this.mediaService.uploadFile(right_video);
            finalRightVideo = url;
            try {
                rightVideoThumbUrl = await this.mediaService.generateAndUploadThumbnail(
                    right_video,
                    url,
                );
            } catch (err) {
                console.error('Failed to generate right video thumb on edit:', err);
                rightVideoThumbUrl = null;
            }
        } else if (hasRightVideoToDelete) {
            finalRightVideo = null;
            rightVideoThumbUrl = null;
        }

        const newMedia: string[] = [];
        if (finalLeftVideo) {
            newMedia.push(finalLeftVideo);
        }
        if (finalRightVideo) {
            newMedia.push(finalRightVideo);
        }

        // Ensure at least one video exists
        if (newMedia.length === 0 && (post.leftVideo || post.rightVideo)) {
            throw new ApiException(
                ResponseCode.INVALID_PARAMETER_VALUE,
                'Post must have at least one video',
            );
        }

        assertPostWordLimit(described);
        const newContent =
            described !== undefined
                ? withLeadingTags(described, [
                      courseHashtag(post.courseId ?? post.ownerId),
                      exerciseHashtag(post.exerciseId ?? post.id),
                  ])
                : post.content;
        let uniqueHashtags = post.hashtags || [];
        if (described !== undefined) {
            const extractedHashtags = (newContent.match(/#[\p{L}\p{N}_]+/gu) || []).map(
                (t: string) => t.toLowerCase(),
            );
            uniqueHashtags = Array.from(new Set(extractedHashtags));
        }

        // Reject a stale edit instead of overwriting media or text committed by another request.
        let updatedPost: Post;
        try {
            updatedPost = await this.prisma.post.update({
                where: {
                    id: postId,
                    ownerId: post.ownerId,
                    isLocked: false,
                    content: post.content,
                    hashtags: { equals: post.hashtags },
                    media: { equals: post.media },
                    leftVideo: post.leftVideo,
                    rightVideo: post.rightVideo,
                    leftVideoThumb: (post as PostWithThumbs).leftVideoThumb,
                    rightVideoThumb: (post as PostWithThumbs).rightVideoThumb,
                    ...(post.exerciseId && videosChanged ? { gradingStatus: { not: GRADING_STATUS.GRADING } } : {}),
                },
                data: {
                    content: newContent,
                    hashtags: uniqueHashtags,
                    media: newMedia,
                    leftVideo: finalLeftVideo,
                    rightVideo: finalRightVideo,
                    leftVideoThumb: leftVideoThumbUrl,
                    rightVideoThumb: rightVideoThumbUrl,
                },
            });
        } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
                throw new ApiException(ResponseCode.ACTION_DONE_PREVIOUSLY, 'Post changed while editing');
            }
            throw error;
        }

        await this.searchService.indexPost(updatedPost);

        // Bài nộp đổi video thì điểm cũ không còn đúng: chấm lại.
        if (post.exerciseId && videosChanged) {
            await this.restartGrading(post, true);
        }

        return {
            id: updatedPost.id,
        };
    }

    async deletePost(
        postId: string,
        requester: Pick<User, 'id' | 'phonenumber'> & Partial<Pick<User, 'role'>>,
    ) {
        const notFound = () => new ApiException(ResponseCode.POST_NOT_FOUND, 'Post not found');
        const isPrismaError = (error: unknown, code: string) =>
            error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;

        let post: Post | null;
        try {
            post = await this.prisma.post.findUnique({ where: { id: postId } });
        } catch (error) {
            // P2023: id không phải UUID hợp lệ -> coi như không tồn tại thay vì lỗi DB.
            throw isPrismaError(error, 'P2023') ? notFound() : error;
        }
        if (!post) {
            throw notFound();
        }

        // Chủ bài, GV của khóa (bài nộp của HV trong khóa mình) hoặc admin (ADMIN_PHONES) được xóa.
        const adminPhones =
            this.configService?.get<string>('ADMIN_PHONES') ?? process.env.ADMIN_PHONES;
        const isCourseTeacher = requester.role === 'GV' && post.courseId === requester.id;
        if (
            post.ownerId !== requester.id &&
            !isCourseTeacher &&
            !isAdminPhone(requester.phonenumber, adminPhones)
        ) {
            throw new ApiException(ResponseCode.NOT_ACCESS, 'Not access');
        }

        try {
            await this.prisma.post.delete({ where: { id: postId } });
        } catch (error) {
            // P2025: bài vừa bị request khác xóa giữa lúc kiểm tra và xóa.
            throw isPrismaError(error, 'P2025') ? notFound() : error;
        }
        await this.searchService.removePost(postId);
        return { message: 'Post deleted successfully' };
    }

    async getPost(token: string, postId: string, user_id?: string) {
        const requester = await this.prisma.user.findFirst({
            where: { token },
        });

        if (!requester) {
            throw new ApiException(ResponseCode.TOKEN_INVALID, 'Token is invalid');
        }

        if (requester.status === 'LOCKED') {
            throw new ApiException(ResponseCode.ACCOUNT_LOCKED, 'Account is locked');
        }

        // Determine effective viewer (for impersonation)
        let viewer = requester;
        if (user_id) {
            if (requester.role !== 'GV') {
                throw new ApiException(ResponseCode.NOT_ACCESS, 'Not access');
            }
            try {
                const targetUser = await this.prisma.user.findUnique({
                    where: { id: user_id },
                });
                if (!targetUser) {
                    throw new ApiException(
                        ResponseCode.INVALID_PARAMETER_VALUE,
                        'Invalid parameter value',
                    );
                }
                viewer = targetUser;
            } catch (err) {
                if (err instanceof ApiException) {
                    throw err;
                }
                throw new ApiException(
                    ResponseCode.INVALID_PARAMETER_VALUE,
                    'Invalid parameter value',
                );
            }
        }

        let post: (Post & { owner: User }) | null = null;
        try {
            post = await this.prisma.post.findUnique({
                where: { id: postId },
                include: {
                    owner: true,
                },
            });
        } catch {
            throw new ApiException(ResponseCode.POST_NOT_FOUND, 'Post not found');
        }

        if (!post) {
            throw new ApiException(ResponseCode.POST_NOT_FOUND, 'Post not found');
        }

        // Check if post is locked (violation) -> Return 9992 as per Test Case 3
        if (post.isLocked) {
            throw new ApiException(ResponseCode.POST_NOT_FOUND, 'Post not found');
        }

        const isBlockedRelation = await this.prisma.block.findFirst({
            where: betweenAccounts(post.ownerId, viewer.id),
        });

        const is_blocked = isBlockedRelation ? '1' : '0';

        // Calculate counts
        const commentCount = await this.prisma.comment.count({
            where: { postId: post.id, ...visibleTextComments(viewer.id) },
        });
        const likeCount = post.likeIds?.length || 0;
        const isLiked = (post.likeIds || []).includes(viewer.id);

        // Lecturer and Author
        const author = {
            id: post.owner.id,
            name: post.owner.username || 'Người dùng',
            avatar: post.owner.avatar || 'default_avatar.jpg',
        };

        let lecturer: { id: string; name: string; avatar: string } | undefined;
        // Add lecturer info if exercise_id exists and author != lecturer
        if (post.exerciseId && post.ownerId !== post.courseId && post.courseId) {
            try {
                const lecturerUser = await this.prisma.user.findFirst({
                    where: { id: post.courseId },
                });
                if (lecturerUser) {
                    lecturer = {
                        id: lecturerUser.id,
                        name: lecturerUser.username || 'Giảng viên',
                        avatar: lecturerUser.avatar || 'default_lecturer_avatar.jpg',
                    };
                }
            } catch {
                // Ignore: courseId may not be a valid UUID
            }
        }

        // [Test Case 4]: If blocked, return empty fields except id and is_blocked
        const responseData: PostResponse = {
            id: post.id,
            is_blocked,
        };

        if (is_blocked === '0') {
            responseData.described = post.content || '';
            responseData.created = Math.floor(post.createdAt.getTime() / 1000).toString();
            responseData.modified = Math.floor(post.updatedAt.getTime() / 1000).toString();
            responseData.like = likeCount.toString();
            responseData.comment = commentCount.toString();
            responseData.is_liked = isLiked ? '1' : '0';
            responseData.video = post.media.map((url, index) => {
                let thumbUrl = '';
                const postWithThumbs = post as unknown as PostWithThumbs;
                if (url === post.leftVideo && postWithThumbs.leftVideoThumb) {
                    thumbUrl = this.mediaService.getProxiedUrl(postWithThumbs.leftVideoThumb);
                } else if (url === post.rightVideo && postWithThumbs.rightVideoThumb) {
                    thumbUrl = this.mediaService.getProxiedUrl(postWithThumbs.rightVideoThumb);
                }
                return {
                    url: this.mediaService.getProxiedUrl(url),
                    thumb: thumbUrl || `thumbnail_${index}.jpg`,
                    side: videoSide(post, url),
                };
            });
            responseData.author = author;

            // "nếu author và lecturer là một thì không cần trường này"
            if (lecturer) {
                responseData.lecturer = lecturer;
                responseData.exercise_id = post.exerciseId || '';
            }

            responseData.can_edit = canManagePost(post, requester) ? '1' : '0';
            responseData.edited_times = '0';

            if (lecturer) {
                responseData.lecturer = lecturer;
            }

            // Bài nộp: cho giao diện biết đang chấm, đã chấm hay lỗi (kèm lý do)
            if (post.exerciseId) {
                responseData.grading_status = post.gradingStatus;
                if (post.gradingError) {
                    responseData.grading_error = post.gradingError;
                }
            }

            // Time series poses logic (if student viewing a teacher's post)
            if (viewer.role === 'HV' && post.owner.role === 'GV') {
                responseData.time_series_poses = [
                    {
                        frame: [
                            {
                                frame_id: '0',
                                created: Math.floor(Date.now() / 1000).toString(),
                                poses: [
                                    {
                                        pose_name: 'nose',
                                        pose_coord: {
                                            x: '0.0',
                                            y: '0.0',
                                            z: '0.0',
                                        },
                                        confident: '0.0',
                                    },
                                ],
                            },
                        ],
                    },
                ];
            }
        } else {
            // Blocked: return empty structures for required fields
            responseData.described = '';
            responseData.created = '';
            responseData.modified = '';
            responseData.like = '0';
            responseData.comment = '0';
            responseData.is_liked = '0';
            responseData.video = [];
            responseData.author = { id: '', name: '', avatar: '' };
            responseData.exercise_id = '';
            responseData.edited_times = '0';
        }

        return responseData;
    }

    async getListPosts(
        token?: string,
        category_id?: string,
        last_id?: string,
        index?: string,
        count?: string,
        user_id?: string,
    ) {
        if (!token) {
            throw new ApiException(ResponseCode.TOKEN_INVALID, 'Token is invalid');
        }
        const requester = await this.prisma.user.findFirst({ where: { token } });
        if (!requester) {
            throw new ApiException(ResponseCode.TOKEN_INVALID, 'Token is invalid');
        }
        if (requester.status === 'LOCKED') {
            throw new ApiException(ResponseCode.ACCOUNT_LOCKED, 'Account is locked');
        }

        const nIndex = index ? parseInt(index, 10) : 0;
        const nCount = count ? parseInt(count, 10) : 10;

        if (isNaN(nIndex) || isNaN(nCount) || nIndex < 0 || nCount <= 0) {
            throw new ApiException(ResponseCode.INVALID_PARAMETER_VALUE, 'Invalid parameter value');
        }

        let viewerId: string | undefined = requester?.id;
        if (user_id && requester && requester.role === 'GV') {
            const targetUser = await this.prisma.user.findUnique({ where: { id: user_id } });
            if (targetUser) {
                viewerId = targetUser.id;
            }
        }

        // [REQ]: Không hiển thị bài của những người bị chặn
        let blockedIds: string[] = [];
        if (viewerId) {
            const blockedUsers = await this.prisma.block.findMany({
                where: {
                    OR: [{ blockerId: viewerId }, { blockedId: viewerId }],
                },
            });
            blockedIds = blockedUsers.map((b) =>
                b.blockerId === viewerId ? b.blockedId : b.blockerId,
            );
        }

        const where: Prisma.PostWhereInput = {};

        if (blockedIds.length > 0) {
            where.ownerId = { notIn: blockedIds };
        }

        if (user_id) {
            if (blockedIds.includes(user_id)) {
                // If searching for a blocked user, return no data
                where.ownerId = 'non_existent_id';
            } else {
                where.ownerId = user_id;
            }
        }

        let lastPost: Post | null = null;
        if (last_id) {
            lastPost = await this.prisma.post.findUnique({
                where: { id: last_id },
            });
            if (lastPost && lastPost.createdAt) {
                where.createdAt = { lt: lastPost.createdAt };
            }
        }

        // [REQ]: Ưu tiên các bài viết của khóa học đã đăng ký
        let teacherIds: string[] = [];
        if (viewerId) {
            const enrollments = await this.prisma.enrollment.findMany({
                where: { studentId: viewerId },
                select: { teacherId: true },
            });
            // Giảng viên bị chặn không được ưu tiên: teacherWhere ghi đè ownerId nên phải loại ở đây.
            teacherIds = enrollments.map((e) => e.teacherId).filter((id) => !blockedIds.includes(id));
        }

        const skipTotal = nIndex * nCount;
        const takeTotal = nCount;

        const postInclude = { owner: true, _count: { select: {
            comments: { where: visibleTextComments(requester?.id) },
        } } } as const;
        type PostWithCount = Post & { owner: User; _count: { comments: number } };

        let finalPosts: PostWithCount[] = [];

        if (user_id) {
            // When filtering by a specific user, skip teacher-priority logic entirely
            finalPosts = await this.prisma.post.findMany({
                where,
                include: postInclude,
                orderBy: { createdAt: 'desc' },
                skip: skipTotal,
                take: takeTotal,
            });
        } else {
            // 1. Prepare teacher filter — no user_id constraint, safe to override ownerId
            const teacherWhere: Prisma.PostWhereInput = {
                ...where,
                ownerId: { in: teacherIds },
            };
            const totalTeacherPosts =
                teacherIds.length > 0 ? await this.prisma.post.count({ where: teacherWhere }) : 0;

            // 2. Prepare others filter
            const othersWhere: Prisma.PostWhereInput = {
                ...where,
                ownerId: { notIn: [...blockedIds, ...teacherIds] },
            };

            if (skipTotal < totalTeacherPosts) {
                // Fetch from teachers first
                const tPosts = await this.prisma.post.findMany({
                    where: teacherWhere,
                    include: postInclude,
                    orderBy: { createdAt: 'desc' },
                    skip: skipTotal,
                    take: takeTotal,
                });
                finalPosts = [...tPosts];

                if (finalPosts.length < takeTotal) {
                    // Need more from others to fill the page
                    const remaining = takeTotal - finalPosts.length;
                    const oPosts = await this.prisma.post.findMany({
                        where: othersWhere,
                        include: postInclude,
                        orderBy: { createdAt: 'desc' },
                        skip: 0,
                        take: remaining,
                    });
                    finalPosts = [...finalPosts, ...oPosts];
                }
            } else {
                // Skip past teacher posts, fetch only from others
                const othersSkip = skipTotal - totalTeacherPosts;
                const oPosts = await this.prisma.post.findMany({
                    where: othersWhere,
                    include: postInclude,
                    orderBy: { createdAt: 'desc' },
                    skip: othersSkip,
                    take: takeTotal,
                });
                finalPosts = [...oPosts];
            }
        }

        const posts: PostWithCount[] = finalPosts;

        if (posts.length === 0 && nIndex === 0) {
            throw new ApiException(ResponseCode.NO_DATA, 'No data');
        }

        const lastIdReported = posts.length > 0 ? posts[posts.length - 1].id : last_id || '';

        // Calculate new_items count
        let newItemsCount = 0;
        if (lastPost) {
            newItemsCount = await this.prisma.post.count({
                where: {
                    createdAt: { gt: lastPost.createdAt },
                },
            });
        }

        const mappedPosts = (
            await Promise.all(
                posts.map(async (post) => {
                    const content = post.content || '';
                    const media = post.media || [];

                    const isLiked = requester ? (post.likeIds || []).includes(requester.id) : false;

                    let isBlocked = false;
                    if (viewerId) {
                        const blockRelationship = await this.prisma.block.findFirst({
                            where: {
                                OR: [
                                    { blockerId: post.ownerId, blockedId: viewerId },
                                    { blockerId: viewerId, blockedId: post.ownerId },
                                ],
                            },
                        });
                        isBlocked = !!blockRelationship;
                    }

                    const canEdit = canManagePost(post, requester);
                    const canComment = !post.isLocked;

                    return {
                        post_id: post.id,
                        described: content,
                        video: media.map((url, idx) => {
                            let thumbUrl = '';
                            const postWithThumbs = post as unknown as PostWithThumbs;
                            if (url === post.leftVideo && postWithThumbs.leftVideoThumb) {
                                thumbUrl = this.mediaService.getProxiedUrl(
                                    postWithThumbs.leftVideoThumb,
                                );
                            } else if (url === post.rightVideo && postWithThumbs.rightVideoThumb) {
                                thumbUrl = this.mediaService.getProxiedUrl(
                                    postWithThumbs.rightVideoThumb,
                                );
                            }
                            return {
                                url: this.mediaService.getProxiedUrl(url),
                                thumb: thumbUrl || `thumbnail_${idx}.jpg`,
                                side: videoSide(post, url),
                            };
                        }),
                        created: (post.createdAt.getTime() / 1000).toString(),
                        like: (post.likeIds?.length || 0).toString(),
                        comment: (post._count?.comments || 0).toString(),
                        is_liked: isLiked ? '1' : '0',
                        is_blocked: isBlocked ? '1' : '0',
                        can_comment: canComment ? '1' : '0',
                        can_edit: canEdit ? '1' : '0',
                        banned: post.owner.status === 'LOCKED' ? '1' : '0',
                        author: {
                            id: post.owner.id,
                            username: post.owner.username || '',
                            avatar: post.owner.avatar || '',
                            role: post.owner.role,
                        },
                        exercise_id: post.exerciseId || '',
                        time_series_poses: post.owner.role === 'GV' ? [] : undefined,
                    };
                }),
            )
        ).filter((post) => post !== null && (post.described !== '' || post.video.length > 0));

        if (mappedPosts.length === 0 && posts.length > 0 && nIndex === 0) {
            throw new ApiException(ResponseCode.NO_DATA, 'No data');
        }

        return {
            posts: mappedPosts,
            new_items: newItemsCount.toString(),
            last_id: lastIdReported || '',
        };
    }

    async checkNewItem(last_id?: string, _category_id?: string) {
        if (!last_id) {
            return { new_items: '0' };
        }

        const lastPost = await this.prisma.post.findUnique({
            where: { id: last_id },
        });

        if (!lastPost || !lastPost.createdAt) {
            return { new_items: '0' };
        }

        const newCount = await this.prisma.post.count({
            where: {
                createdAt: { gt: lastPost.createdAt },
            },
        });

        return { new_items: newCount.toString() };
    }

    async searchPosts(
        token?: string,
        keyword?: string,
        category_id?: string,
        duration_min?: string,
        duration_max?: string,
        user_id?: string,
        index?: string,
        count?: string,
    ) {
        if (!keyword) {
            throw new ApiException(ResponseCode.INVALID_PARAMETER_VALUE, 'Invalid keyword');
        }

        if (!token) {
            throw new ApiException(ResponseCode.TOKEN_INVALID, 'Token is invalid');
        }

        const requester = await this.prisma.user.findFirst({ where: { token } });
        if (!requester) {
            throw new ApiException(ResponseCode.TOKEN_INVALID, 'Token is invalid');
        }

        if (requester.status === 'LOCKED') {
            throw new ApiException(ResponseCode.ACCOUNT_LOCKED, 'Account is locked');
        }

        // Ứng dụng phải tạo ra xâu chuẩn từ keyword
        const standardizedKeyword = keyword.trim().replace(/\s+/g, ' ').toLowerCase();

        // Lưu lịch sử mỗi lượt tìm một lần (cả #hashtag): bỏ qua trang "tải thêm" và request lặp trong 10 giây (BUG-13)
        if (standardizedKeyword && (!index || parseInt(index, 10) === 0)) {
            try {
                const recent = await this.prisma.searchHistory.findFirst({
                    where: {
                        userId: requester.id,
                        keyword: standardizedKeyword,
                        durationMin: duration_min ?? null,
                        durationMax: duration_max ?? null,
                        createdAt: { gte: new Date(Date.now() - 10_000) },
                    },
                });
                if (!recent) {
                    await this.prisma.searchHistory.create({
                        data: {
                            userId: requester.id,
                            keyword: standardizedKeyword,
                            durationMin: duration_min,
                            durationMax: duration_max,
                        },
                    });
                }
            } catch (err) {
                console.error('Failed to save search history:', err);
            }
        }

        const nIndex = index ? parseInt(index, 10) : 0;
        const nCount = count ? parseInt(count, 10) : 10;

        // [Test Case 13]: Kiểm tra index và count hợp lệ
        if (isNaN(nIndex) || isNaN(nCount) || nIndex < 0 || nCount <= 0) {
            throw new ApiException(ResponseCode.INVALID_PARAMETER_VALUE, 'Invalid index or count');
        }

        // Lấy danh sách những người liên quan đến block
        const allBlocks = await this.prisma.block.findMany({
            where: {
                OR: [{ blockerId: requester.id }, { blockedId: requester.id }],
            },
        });
        const blockedUserIds = allBlocks
            .flatMap((b) => [b.blockerId, b.blockedId])
            .filter((id) => id !== requester.id);

        let where: Prisma.PostWhereInput;
        const searchTags = standardizedKeyword.split(' ').filter((w) => w !== '');
        const isHashtagSearch = searchTags.length > 0 && searchTags.every((w) => w.startsWith('#'));

        let esPostIds: string[] = [];
        try {
            const esResults = await this.searchService.searchPosts(
                isHashtagSearch ? '' : keyword,
                isHashtagSearch ? searchTags : [],
            );
            esPostIds = esResults.map((res: any) => String(res.id));
        } catch (e) {
            console.error('ES search failed, fallback to DB', e);
        }

        if (esPostIds.length > 0) {
            where = { id: { in: esPostIds } };
        } else {
            if (isHashtagSearch) {
                where = {
                    hashtags: { hasEvery: searchTags },
                };
            } else {
                where = {
                    content: { contains: keyword, mode: 'insensitive' },
                };
            }
        }

        if (blockedUserIds.length > 0) {
            where.ownerId = { notIn: blockedUserIds };
        }

        if (user_id) {
            if (blockedUserIds.includes(user_id)) {
                where.ownerId = 'non_existent_id';
            } else {
                where.ownerId = user_id;
            }
        }

        const skip = nIndex * nCount;

        const posts = await this.prisma.post.findMany({
            where,
            include: { owner: true, _count: { select: { comments: { where: visibleTextComments(requester.id) } } } },
            orderBy: { createdAt: 'desc' },
            skip,
            take: nCount,
        });

        // Search for users whose username contains the keyword
        const users = await this.prisma.user.findMany({
            where: {
                username: { contains: keyword, mode: 'insensitive' },
                id: { notIn: [...blockedUserIds, requester.id] },
                status: 'ACTIVE',
            },
            select: {
                id: true,
                username: true,
                avatar: true,
                role: true,
            },
            take: nCount,
        });

        if (posts.length === 0 && users.length === 0 && nIndex === 0) {
            throw new ApiException(ResponseCode.NO_DATA, 'No data');
        }

        const mappedPosts = (
            await Promise.all(
                posts.map(async (post) => {
                    if (!post.owner || !post.owner.id) {
                        return null;
                    }

                    const content = post.content || '';
                    const media = post.media || [];

                    const isLiked = (post.likeIds || []).includes(requester.id);

                    const blockRelationship = await this.prisma.block.findFirst({
                        where: {
                            OR: [
                                { blockerId: post.ownerId, blockedId: requester.id },
                                { blockerId: requester.id, blockedId: post.ownerId },
                            ],
                        },
                    });
                    const isBlocked = !!blockRelationship;

                    const canEdit = canManagePost(post, requester);
                    const canComment = !post.isLocked;

                    return {
                        post_id: post.id,
                        described: content,
                        video: media.map((url, idx) => {
                            let thumbUrl = '';
                            const postWithThumbs = post as unknown as PostWithThumbs;
                            if (url === post.leftVideo && postWithThumbs.leftVideoThumb) {
                                thumbUrl = this.mediaService.getProxiedUrl(
                                    postWithThumbs.leftVideoThumb,
                                );
                            } else if (url === post.rightVideo && postWithThumbs.rightVideoThumb) {
                                thumbUrl = this.mediaService.getProxiedUrl(
                                    postWithThumbs.rightVideoThumb,
                                );
                            }
                            return {
                                url: this.mediaService.getProxiedUrl(url),
                                thumb: thumbUrl || `thumbnail_${idx}.jpg`,
                                side: videoSide(post, url),
                            };
                        }),
                        created: post.createdAt.toISOString(),
                        like: (post.likeIds?.length || 0).toString(),
                        comment: (post._count?.comments || 0).toString(),
                        is_liked: isLiked ? '1' : '0',
                        is_blocked: isBlocked ? '1' : '0',
                        can_comment: canComment ? '1' : '0',
                        can_edit: canEdit ? '1' : '0',
                        banned: post.owner.status === 'LOCKED' ? '1' : '0',
                        author: {
                            id: post.owner.id,
                            username: post.owner.username || '',
                            avatar: post.owner.avatar || '',
                            role: post.owner.role,
                        },
                        exercise_id: post.exerciseId || '',
                        time_series_poses: post.owner.role === 'GV' ? [] : undefined,
                    };
                }),
            )
        ).filter((post) => post !== null && (post.described !== '' || post.video.length > 0));

        if (mappedPosts.length === 0 && posts.length > 0 && nIndex === 0) {
            throw new ApiException(ResponseCode.NO_DATA, 'No data');
        }

        return {
            posts: mappedPosts,
            users: users.map((u) => ({
                id: u.id,
                username: u.username || '',
                avatar: u.avatar || '',
                role: u.role,
            })),
        };
    }

    async getComment(
        token: string,
        postId: string,
        index: number,
        count: number,
        user_id?: string,
    ) {
        const requester = await this.prisma.user.findFirst({ where: { token } });
        if (!requester) {
            throw new ApiException(ResponseCode.TOKEN_INVALID, 'Token is invalid');
        }

        if (requester.status === 'LOCKED') {
            throw new ApiException(ResponseCode.ACCOUNT_LOCKED, 'Account is locked');
        }

        let viewer = requester;
        if (user_id) {
            if (requester.role !== 'GV') {
                throw new ApiException(ResponseCode.NOT_ACCESS, 'Not access');
            }
            const targetUser = await this.prisma.user.findUnique({ where: { id: user_id } });
            if (!targetUser) {
                throw new ApiException(ResponseCode.USER_NOT_VALIDATED, 'User not validated');
            }
            viewer = targetUser;
        }

        const post = await this.prisma.post.findUnique({ where: { id: postId } });
        if (!post) {
            throw new ApiException(ResponseCode.POST_NOT_FOUND, 'Post not found');
        }

        if (post.isLocked) {
            throw new ApiException(ResponseCode.ACTION_DONE_PREVIOUSLY, 'Action done previously');
        }

        if (isNaN(index) || isNaN(count) || index < 0 || count <= 0) {
            throw new ApiException(ResponseCode.INVALID_PARAMETER_VALUE, 'Invalid parameter value');
        }

        const isBlocked = await this.prisma.block.findFirst({
            where: betweenAccounts(post.ownerId, viewer.id),
        });
        if (isBlocked) return { data: [], is_blocked: '1' };

        const allBlocks = await this.prisma.block.findMany({
            where: {
                OR: [{ blockerId: viewer.id }, { blockedId: viewer.id }],
            },
        });
        const blockedUserIds = allBlocks
            .flatMap((b) => [b.blockerId, b.blockedId])
            .filter((id) => id !== viewer.id);

        const skip = index * count;

        const comments = await this.prisma.comment.findMany({
            where: {
                postId,
                ...(blockedUserIds.length > 0 ? { authorId: { notIn: blockedUserIds } } : {}),
            },
            include: {
                author: {
                    select: { id: true, username: true, avatar: true },
                },
            },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            skip,
            take: count,
        });

        if (comments.length === 0 && index === 0) {
            throw new ApiException(ResponseCode.NO_DATA, 'No data');
        }

        const data = comments.map((c) => ({
            id: c.id,
            comment: c.content,
            score: c.score,
            detail_mistakes: c.detailMistakes,
            created: c.createdAt.toISOString(),
            poster: {
                id: c.author.id,
                name: c.author.username ?? '',
                avatar: c.author.avatar ?? '',
            },
        }));

        return {
            data,
            is_blocked: '0',
        };
    }

    async setComment(
        token: string,
        postId: string,
        index: number,
        count: number,
        comment?: string,
        score?: string,
        detail_mistakes?: string,
    ) {
        const user = await this.prisma.user.findFirst({ where: { token } });
        if (!user || user.id === SYSTEM_BOT_USER_ID) {
            throw new ApiException(ResponseCode.TOKEN_INVALID, 'Token is invalid');
        }

        if (user.status === 'LOCKED') {
            throw new ApiException(ResponseCode.ACCOUNT_LOCKED, 'Account is locked');
        }

        const post = await this.prisma.post.findUnique({ where: { id: postId } });
        if (!post) {
            throw new ApiException(ResponseCode.POST_NOT_FOUND, 'Post not found');
        }

        if (post.isLocked) {
            throw new ApiException(ResponseCode.ACTION_DONE_PREVIOUSLY, 'Action done previously');
        }

        const hasComment = comment !== undefined && comment.trim() !== '';
        const hasScore = score !== undefined && score.trim() !== '';

        if (!hasComment && !hasScore) {
            throw new ApiException(ResponseCode.MISSING_PARAMETER, 'Missing parameter');
        }

        if (hasComment && hasScore) {
            throw new ApiException(ResponseCode.INVALID_PARAMETER_VALUE, 'Invalid parameter value');
        }

        // Giống giao diện: đếm theo ký tự hiển thị (emoji tính 1).
        if (hasComment && Array.from(comment.trim()).length > MAX_COMMENT_LENGTH) {
            throw new ApiException(
                ResponseCode.INVALID_PARAMETER_VALUE,
                `Bình luận tối đa ${MAX_COMMENT_LENGTH} ký tự`,
            );
        }

        if (hasScore) {
            // Điểm đăng dưới tên "Hệ thống" nên chỉ GV được gửi, và phải là số 0..100.
            if (user.role !== 'GV') {
                throw new ApiException(ResponseCode.NOT_ACCESS, 'Only teachers can post scores');
            }
            const scoreText = (score ?? '').trim();
            if (!/^\d{1,3}(\.\d+)?$/.test(scoreText) || Number(scoreText) > 100) {
                throw new ApiException(ResponseCode.INVALID_PARAMETER_VALUE, 'Score must be a number from 0 to 100');
            }
        }

        if (hasComment && (!Number.isSafeInteger(index) || !Number.isSafeInteger(count) ||
            index < 0 || count <= 0 || !Number.isSafeInteger(index * count))) {
            throw new ApiException(ResponseCode.INVALID_PARAMETER_VALUE, 'Invalid parameter value');
        }

        const isBlocked = await this.prisma.block.findFirst({
            where: betweenAccounts(post.ownerId, user.id),
        });

        if (hasComment && isBlocked) {
            throw new ApiException(ResponseCode.NOT_ACCESS, 'Cannot comment on this post');
        }

        // Score comments are attributed to the system bot, not the requester,
        // so they appear as posted by "Hệ thống" instead of the post author.
        const commentAuthorId = hasScore ? SYSTEM_BOT_USER_ID : user.id;

        const writeAndReadComments = async (db: Prisma.TransactionClient) => {
            await db.comment.create({
                data: {
                    postId,
                    authorId: commentAuthorId,
                    ...(hasComment
                        ? { content: comment }
                        : { score, detailMistakes: detail_mistakes ?? null }),
                },
            });

            if (!hasComment) await this.notifyPostInteraction(post, user, 'comment');

            const allBlocks = await db.block.findMany({
                where: {
                    OR: [{ blockerId: user.id }, { blockedId: user.id }],
                },
            });
            const blockedUserIds = allBlocks
                .flatMap((b) => [b.blockerId, b.blockedId])
                .filter((id) => id !== user.id);

            const skip = index * count;
            const comments = await db.comment.findMany({
                where: {
                    postId,
                    ...(blockedUserIds.length > 0 ? { authorId: { notIn: blockedUserIds } } : {}),
                },
                include: {
                    author: {
                        select: { id: true, username: true, avatar: true },
                    },
                },
                orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                skip,
                take: count,
            });

            const data = comments.map((c) => ({
                id: c.id,
                comment: c.content ?? '',
                created: c.createdAt.toISOString(),
                poster: {
                    id: c.author.id,
                    name: c.author.username ?? '',
                    avatar: c.author.avatar ?? '',
                },
            }));

            return {
                data,
                is_blocked: isBlocked ? '1' : '0',
            };
        };
        // The legacy score path retains its behavior. Ordinary comments commit with the response read.
        if (!hasComment) return writeAndReadComments(this.prisma);
        const result = await this.prisma.$transaction(writeAndReadComments);
        await this.publishPostUpdate(postId, 'comment', user.id);
        await this.notifyPostInteraction(post, user, 'comment');
        return result;
    }

    async likePost(token: string, postId: string) {
        const user = await this.prisma.user.findFirst({ where: { token } });
        if (!user) {
            throw new ApiException(ResponseCode.TOKEN_INVALID, 'Token is invalid');
        }

        if (user.status === 'LOCKED') {
            throw new ApiException(ResponseCode.ACCOUNT_LOCKED, 'Account is locked');
        }

        const { post, updated, alreadyLiked } = await this.togglePostLike(postId, user.id);
        await this.publishPostUpdate(postId, 'like', user.id);

        if (!alreadyLiked) await this.notifyPostInteraction(post, user, 'like');

        const rawCount = updated.likeIds.length;
        const safeCount = Math.max(0, rawCount);

        const isLiked = alreadyLiked ? '0' : '1';
        const correctedCount = isLiked === '1' && safeCount === 0 ? '1' : safeCount.toString();

        return {
            like: correctedCount,
            is_liked: isLiked,
        };
    }

    private async togglePostLike(postId: string, userId: string) {
        for (let attempt = 0; ; attempt++) {
            const post = await this.prisma.post.findUnique({ where: { id: postId } });
            if (!post) throw new ApiException(ResponseCode.POST_NOT_FOUND, 'Post not found');
            if (post.isLocked) {
                throw new ApiException(ResponseCode.ACTION_DONE_PREVIOUSLY, 'Action done previously');
            }
            if (post.ownerId !== userId && await this.prisma.block.findFirst({
                where: betweenAccounts(post.ownerId, userId),
            })) {
                throw new ApiException(ResponseCode.NOT_ACCESS, 'Cannot like this post');
            }

            const likes = new Set(post.likeIds);
            const alreadyLiked = likes.delete(userId);
            if (!alreadyLiked) likes.add(userId);

            try {
                const updated = await this.prisma.post.update({
                    where: { id: postId, isLocked: false, likeIds: { equals: post.likeIds } },
                    data: { likeIds: { set: [...likes] } },
                });
                return { post, updated, alreadyLiked };
            } catch (error) {
                // A concurrent toggle can change the array between reading and writing it.
                if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2025' || attempt >= 7) {
                    throw error;
                }
            }
        }
    }

    private async notifyPostInteraction(post: Post, user: User, type: PostUpdateType): Promise<void> {
        if (post.ownerId === user.id || !this.prisma.pushSetting || !this.prisma.notification) return;
        try {
            const where = { userId: post.ownerId };
            const setting = await this.prisma.pushSetting.findUnique({ where }) ??
                await this.prisma.pushSetting.upsert({ where, create: where, update: {} });
            if (!setting || setting.notificationOn !== 1 || setting.likeComment !== 1) return;

            const action = type === 'like' ? 'thích' : 'bình luận về';
            const notif = await this.prisma.notification.create({
                data: {
                    ...where,
                    actorId: user.id,
                    type,
                    objectId: post.id,
                    title: `${user.username || 'Người dùng'} đã ${action} bài viết của bạn`,
                    avatar: user.avatar || 'default_avatar.jpg',
                    groupType: type === 'like' ? 1 : 2,
                    isRead: false,
                },
            });

            this.eventsGateway?.sendPushNotification(post.ownerId, {
                type: notif.type ?? 'home',
                object_id: notif.objectId ?? '0',
                title: notif.title,
                notificationId: notif.id,
                created: notif.createdAt.toISOString(),
                avatar: notif.avatar ?? 'app_icon',
                group: notif.groupType === 0 ? '0' : '1',
                read: '0',
            });
        } catch {
            this.logger.warn(`Could not send post notification (${type}) for ${post.id}`);
        }
    }

    private async publishPostUpdate(postId: string, type: PostUpdateType, actorId: string): Promise<void> {
        try {
            await this.eventsGateway?.publishPostUpdate(postId, type, actorId);
        } catch {
            this.logger.warn(`Could not publish post update (${type}) for ${postId}`);
        }
    }

    async reportPost(token: string, postId: string, subject: string, details: string) {
        const user = await this.prisma.user.findFirst({ where: { token } });
        if (!user) {
            throw new ApiException(ResponseCode.TOKEN_INVALID, 'Token is invalid');
        }

        if (user.status === 'LOCKED') {
            throw new ApiException(ResponseCode.ACCOUNT_LOCKED, 'Account is locked');
        }

        const post = await this.prisma.post.findUnique({ where: { id: postId } });
        if (!post) {
            throw new ApiException(ResponseCode.POST_NOT_FOUND, 'Post not found');
        }

        if (post.isLocked) {
            throw new ApiException(ResponseCode.ACTION_DONE_PREVIOUSLY, 'Action done previously');
        }

        const existed = await this.prisma.report.findUnique({
            where: { postId_userId: { postId, userId: user.id } },
        });
        if (existed) {
            throw new ApiException(ResponseCode.ACTION_DONE_PREVIOUSLY, 'Action done previously');
        }

        try {
            await this.prisma.report.create({ data: { postId, userId: user.id, subject, details } });
        } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
                throw new ApiException(ResponseCode.ACTION_DONE_PREVIOUSLY, 'Action done previously');
            }
            throw error;
        }

        // Send notification to post owner about the report
        if (post.ownerId !== user.id) {
            try {
                let ownerPushSetting = await this.prisma.pushSetting.findUnique({
                    where: { userId: post.ownerId },
                });
                if (!ownerPushSetting) {
                    ownerPushSetting = await this.prisma.pushSetting.upsert({
                        where: { userId: post.ownerId },
                        update: {},
                        create: { userId: post.ownerId },
                    });
                }

                if (
                    ownerPushSetting &&
                    ownerPushSetting.notificationOn === 1 &&
                    ownerPushSetting.report === 1
                ) {
                    const notif = await this.prisma.notification.create({
                        data: {
                            userId: post.ownerId,
                            actorId: user.id,
                            type: 'report',
                            objectId: post.id,
                            title: `Bài viết của bạn đã bị báo cáo vi phạm`,
                            avatar: user.avatar || 'default_avatar.jpg',
                            groupType: 1,
                            isRead: false,
                        },
                    });

                    if (this.eventsGateway) {
                        this.eventsGateway.sendPushNotification(post.ownerId, {
                            type: notif.type ?? 'home',
                            object_id: notif.objectId ?? '0',
                            title: notif.title,
                            notificationId: notif.id,
                            created: notif.createdAt.toISOString(),
                            avatar: notif.avatar ?? 'app_icon',
                            group: notif.groupType === 0 ? '0' : '1',
                            read: '0',
                        });
                    }
                }
            } catch (error) {
                console.error('Lỗi khi gửi thông báo report bài viết', error);
            }
        }

        return {};
    }

    private extractVideoId(url: string | null | undefined): string | null {
        if (!url) {
            return null;
        }
        const match = url.match(/\/videos\/([^/]+)/);
        return match ? match[1] : null;
    }

    private async runGradingJob(
        baseUrl: string,
        apiKey: string,
        subject: string,
        teacherVideoId: string,
        studentVideoId: string,
    ): Promise<{
        score: number;
        rawDistance: number;
        jobId: string;
        report?: SideReport['report'];
    }> {
        const maxWaitMs = Number(process.env.POSE_GRADING_MAX_WAIT_MS ?? 70 * 60 * 1000);
        const initialPollIntervalMs = Number(process.env.POSE_GRADING_POLL_INTERVAL_MS ?? 3000);
        if (
            !Number.isFinite(maxWaitMs) ||
            maxWaitMs <= 0 ||
            !Number.isFinite(initialPollIntervalMs) ||
            initialPollIntervalMs <= 0
        ) {
            throw new Error(
                'Pose grading polling timeout and interval must be positive finite numbers.',
            );
        }
        const response = await fetch(`${baseUrl}/v1/pose-grade/jobs`, {
            method: 'POST',
            headers: {
                accept: 'application/json',
                'Content-Type': 'application/json',
                'X-WHAM-Subject': subject,
                'X-WHAM-Api-Key': apiKey,
            },
            body: JSON.stringify({
                source_video_id_a: teacherVideoId,
                source_video_id_b: studentVideoId,
            }),
            signal: AbortSignal.timeout(Math.min(2147483647, maxWaitMs)),
        });

        if (!response.ok) {
            const errorText = await response.text();
            let parsedError = errorText;
            try {
                const parsed = JSON.parse(errorText) as unknown;
                if (parsed && typeof parsed === 'object') {
                    const parsedRecord = parsed as Record<string, unknown>;
                    parsedError =
                        (typeof parsedRecord.error === 'string' ? parsedRecord.error : null) ||
                        (typeof parsedRecord.message === 'string' ? parsedRecord.message : null) ||
                        errorText;
                }
            } catch {
                // Keep original text
            }
            throw new Error(parsedError);
        }

        const jobData = (await response.json()) as { job_id: string; status: string };
        const jobId = jobData.job_id;

        if (!jobId) {
            throw new Error('Grading server did not return a job_id.');
        }
        const deadline = Date.now() + maxWaitMs;
        const rapidPollingUntil = Date.now() + 30_000;
        const maxPollIntervalMs = 15000;
        let pollIntervalMs = Math.min(initialPollIntervalMs, maxPollIntervalMs);
        while (Date.now() < deadline) {
            await new Promise((resolve) =>
                setTimeout(resolve, Math.min(pollIntervalMs, deadline - Date.now())),
            );
            if (Date.now() >= deadline) {
                break;
            }

            let checkResponse: Response;
            try {
                checkResponse = await fetch(`${baseUrl}/v1/jobs/${jobId}`, {
                    method: 'GET',
                    headers: {
                        accept: 'application/json',
                        'X-WHAM-Subject': subject,
                        'X-WHAM-Api-Key': apiKey,
                    },
                    signal: AbortSignal.timeout(
                        Math.max(1, Math.min(2147483647, deadline - Date.now())),
                    ),
                });
            } catch (error) {
                console.error(`[PoseGrade] Error checking job status: ${String(error)}`);
                pollIntervalMs = Math.min(Math.ceil(pollIntervalMs * 1.5), maxPollIntervalMs);
                continue;
            }

            if (!checkResponse.ok) {
                console.error(`[PoseGrade] Error checking job status: ${checkResponse.statusText}`);
                pollIntervalMs = Math.min(Math.ceil(pollIntervalMs * 1.5), maxPollIntervalMs);
                continue;
            }

            const checkData = (await checkResponse.json()) as {
                status: string;
                job_output?: {
                    score?: number;
                    raw_distance?: number;
                    report?: SideReport['report'];
                };
                error_summary?: string;
            };

            if (checkData.status === 'success') {
                const score = checkData.job_output?.score;
                const rawDistance = checkData.job_output?.raw_distance;
                if (
                    typeof score !== 'number' ||
                    !Number.isFinite(score) ||
                    typeof rawDistance !== 'number' ||
                    !Number.isFinite(rawDistance)
                ) {
                    throw new Error(
                        `Grading job ${jobId} returned an invalid score or raw_distance.`,
                    );
                }
                const report = checkData.job_output?.report;
                return {
                    score,
                    rawDistance,
                    jobId,
                    report: Array.isArray(report?.segments) ? report : undefined,
                };
            }
            if (checkData.status === 'failed') {
                console.error(`[PoseGrade] Job ${jobId} failed on server.`);
                let errMsg = checkData.error_summary || 'Job failed on server';
                try {
                    const parsed = JSON.parse(errMsg) as Record<string, unknown>;
                    if (parsed && typeof parsed.error === 'string') {
                        errMsg = parsed.error;
                    }
                } catch {
                    // Keep original
                }
                throw new Error(errMsg);
            }
            if (checkData.status !== 'queued' && checkData.status !== 'running') {
                throw new Error(
                    `Grading job ${jobId} returned an unknown status: ${checkData.status}`,
                );
            }
            // Keep short jobs responsive. Back off while queued, and limit the
            // request rate once a running job exceeds the first 30 seconds.
            if (checkData.status === 'running') {
                pollIntervalMs = Math.min(
                    Date.now() < rapidPollingUntil ? initialPollIntervalMs : Math.max(initialPollIntervalMs, 3000),
                    maxPollIntervalMs,
                );
            } else {
                pollIntervalMs = Math.min(Math.ceil(pollIntervalMs * 1.5), maxPollIntervalMs);
            }
        }
        throw new Error(`Grading job ${jobId} timed out after ${maxWaitMs} ms.`);
    }

    async triggerPoseGrading(studentPostId: string): Promise<void> {
        if (this.activeGradingPosts.has(studentPostId)) return;
        this.activeGradingPosts.add(studentPostId);
        try {
            await this.gradeSubmission(studentPostId);
        } catch (error) {
            console.error('[PoseGrade] Failed to initialize grading:', error);
            await this.failGrading(studentPostId, this.describeGradingError(error));
        } finally {
            this.activeGradingPosts.delete(studentPostId);
        }
    }

    private async gradeSubmission(studentPostId: string): Promise<void> {
        const studentPost = await this.prisma.post.findUnique({
            where: { id: studentPostId },
        });

        if (!studentPost || !studentPost.exerciseId) {
            // eslint-disable-next-line no-console
            console.log(
                `[PoseGrade] Post ${studentPostId} is not a student submission or not found.`,
            );
            return;
        }
        if (studentPost.gradingStatus !== GRADING_STATUS.GRADING) return;

        const exercisePost = await this.prisma.post.findUnique({
            where: { id: studentPost.exerciseId },
        });

        if (!exercisePost) {
            // eslint-disable-next-line no-console
            console.log(`[PoseGrade] Exercise post ${studentPost.exerciseId} not found.`);
            await this.failGrading(studentPostId, 'Không tìm thấy bài tập mẫu.');
            return;
        }

        const sides: {
            side: 'left' | 'right';
            label: string;
            student?: string | null;
            teacher?: string | null;
        }[] = [
            {
                side: 'left',
                label: 'Video trái',
                student: this.extractVideoId(studentPost.leftVideo),
                teacher: this.extractVideoId(exercisePost.leftVideo),
            },
            {
                side: 'right',
                label: 'Video phải',
                student: this.extractVideoId(studentPost.rightVideo),
                teacher: this.extractVideoId(exercisePost.rightVideo),
            },
        ];
        // Chỉ chấm những phía mà cả HV và GV đều có video
        const pairs = sides.filter((side) => side.student && side.teacher);

        if (pairs.length === 0) {
            await this.failGrading(
                studentPostId,
                'Không tìm thấy video của bạn khớp với video mẫu của giáo viên (trái/phải).',
            );
            return;
        }

        const baseUrl =
            this.configService?.get<string>('MEDIA_BASE_URL') ||
            process.env.MEDIA_BASE_URL ||
            'http://localhost:8000';
        const apiKey =
            this.configService?.get<string>('MEDIA_API_KEY') ||
            process.env.MEDIA_API_KEY ||
            '';
        const subject =
            this.configService?.get<string>('MEDIA_API_SUBJECT') ||
            process.env.MEDIA_API_SUBJECT ||
            'default_subject';

        try {
            // eslint-disable-next-line no-console
            console.log(`[PoseGrade] Submitting sequential jobs for student post ${studentPostId}`);

            // Chạy tuần tự để tránh quá tải GPU
            const results: {
                side: 'left' | 'right';
                label: string;
                score: number;
                rawDistance: number;
                jobId: string;
                report?: SideReport['report'];
            }[] = [];
            for (const pair of pairs) {
                const result = await this.runGradingJob(
                    baseUrl,
                    apiKey,
                    subject,
                    pair.teacher as string,
                    pair.student as string,
                );
                results.push({ side: pair.side, label: pair.label, ...result });
            }

            const averageScore = results.reduce((sum, r) => sum + r.score, 0) / results.length;
            // eslint-disable-next-line no-console
            console.log(
                `[PoseGrade] Graded ${results.length} video(s) for post ${studentPostId}, avg: ${averageScore}`,
            );

            // Báo cáo phải có trước bình luận điểm: giao diện thấy điểm là đi lấy báo cáo ngay.
            // Lỗi ở đây không được làm hỏng việc chấm điểm.
            try {
                const withReport = results.flatMap(({ report, ...side }) =>
                    report
                        ? [{ side: side.side, label: side.label, jobId: side.jobId, score: side.score, raw_distance: side.rawDistance, report }]
                        : [],
                );
                if (withReport.length > 0) {
                    await saveGradingReport(
                        studentPostId,
                        { baseUrl, apiKey, subject },
                        averageScore,
                        withReport,
                    );
                }
            } catch (error) {
                console.error('[PoseGrade] Cannot save the grading report:', error);
            }

            const completedPost = await this.prisma.$transaction(async (transaction) => {
                const post = await transaction.post.update({
                    where: { id: studentPostId, gradingStatus: GRADING_STATUS.GRADING },
                    data: {
                        gradingStatus: GRADING_STATUS.DONE,
                        gradingError: null,
                        gradedAt: new Date(),
                    },
                });
                await transaction.comment.create({
                    data: {
                        postId: studentPostId,
                        authorId: SYSTEM_BOT_USER_ID,
                        score: averageScore.toString(),
                        detailMistakes: results
                            .map((r) => `${r.label}: khoảng cách ${r.rawDistance}.`)
                            .join(' '),
                    },
                });
                return post;
            });
            await notifyServerGradingResult(
                this.prisma,
                this.eventsGateway,
                completedPost,
                GRADING_STATUS.DONE,
                (Math.round(averageScore * 100) / 100).toString(),
            );
        } catch (error) {
            console.error('[PoseGrade] Failed to complete pose grading:', error);
            await this.failGrading(studentPostId, this.describeGradingError(error));
        }
    }

    /** Biến lỗi kỹ thuật thành một câu tiếng Việt cho người dùng, không lộ đường dẫn nội bộ. */
    private describeGradingError(error: unknown): string {
        const raw = error instanceof Error ? error.message : String(error);
        const cause = error instanceof Error && error.cause instanceof Error ? error.cause.message : '';
        const text = raw.split('\n')[0];
        if (/fetch failed|ECONNREFUSED|ECONNRESET|ENOTFOUND/i.test(`${raw} ${cause}`)) {
            return 'Không kết nối được máy chủ chấm điểm. Hãy kiểm tra media server đang chạy rồi chấm lại.';
        }
        if (/timed out|did not finish within|timeout/i.test(text)) {
            return 'Chấm điểm quá thời gian chờ. Hãy chấm lại hoặc dùng video ngắn hơn.';
        }
        if (/Server restarted before/i.test(text)) {
            return 'Máy chủ chấm điểm khởi động lại giữa chừng. Hãy chấm lại.';
        }
        const personMiss = /Could not detect a person clearly in the (\w+) video/i.exec(text);
        if (personMiss) {
            const whose = personMiss[1] === 'reference' ? 'mẫu' : 'của bạn';
            return `Không nhận diện rõ người trong video ${whose}. Hãy quay đủ toàn thân, đủ sáng, rồi nộp lại.`;
        }
        if (
            /Too few usable frames|no readable frames|Cannot open the video|iio\.improps|pyav|moov atom|Invalid data/i.test(
                raw,
            )
        ) {
            return 'Video không đọc được hoặc quá ít khung hình dùng được. Hãy quay lại video khác.';
        }
        if (/GVHMR runner failed/i.test(text)) {
            return 'Máy chủ chấm điểm 3D gặp lỗi khi xử lý video. Hãy chấm lại; nếu vẫn lỗi hãy dùng video khác.';
        }
        // shortcut: lỗi lạ thì chỉ cắt đường dẫn và độ dài, không dịch; thêm mẫu ở trên khi gặp lỗi mới
        const clean = text
            .replace(/[A-Za-z]:\\[^\s'"]*/g, '[đường dẫn]')
            .replace(/\/(?:home|mnt|usr|tmp|var)\/[^\s'"]*/g, '[đường dẫn]')
            .slice(0, 160);
        return `Chấm điểm thất bại: ${clean}`;
    }

    /**
     * Backend khởi động lại thì vòng hỏi kết quả của các bài đang chấm đã mất.
     * Bài nộp chuyển FAILED để giáo viên bấm "Chấm lại"; bài mẫu của GV không bao giờ có điểm nên về NONE.
     */
    async onModuleInit(): Promise<void> {
        try {
            const stuck = await this.prisma.post.findMany({
                where: { gradingStatus: GRADING_STATUS.GRADING },
                select: { id: true, exerciseId: true },
            });
            for (const post of stuck) {
                if (post.exerciseId) {
                    await this.failGrading(
                        post.id,
                        'Hệ thống khởi động lại khi đang chấm. Giáo viên hãy bấm "Chấm lại".',
                    );
                } else {
                    await this.prisma.post.update({
                        where: { id: post.id },
                        data: { gradingStatus: GRADING_STATUS.NONE, gradingError: null },
                    });
                }
            }
        } catch (error) {
            console.error('[PoseGrade] Could not recover posts stuck in GRADING:', error);
        }
    }

    private async failGrading(postId: string, message: string): Promise<void> {
        let failedPost: Post | undefined;
        try {
            failedPost = await this.prisma.$transaction(async (transaction) => {
                const post = await transaction.post.update({
                    where: { id: postId, gradingStatus: GRADING_STATUS.GRADING },
                    data: { gradingStatus: GRADING_STATUS.FAILED, gradingError: message },
                });
                await transaction.comment.create({
                    data: { postId, authorId: SYSTEM_BOT_USER_ID, content: message },
                });
                return post;
            });
        } catch (commentError) {
            if (commentError instanceof Prisma.PrismaClientKnownRequestError && commentError.code === 'P2025') return;
            console.error('[PoseGrade] Failed to record grading failure:', commentError);
        }
        if (failedPost) {
            await notifyServerGradingResult(
                this.prisma,
                this.eventsGateway,
                failedPost,
                GRADING_STATUS.FAILED,
            );
        }
    }

    async regradePost(token: string, postId: string) {
        const user = await this.prisma.user.findFirst({ where: { token } });
        if (!user) {
            throw new ApiException(ResponseCode.TOKEN_INVALID, 'Token is invalid');
        }

        const post = await this.prisma.post.findUnique({ where: { id: postId } });
        if (!post) {
            throw new ApiException(ResponseCode.POST_NOT_FOUND, 'Post not found');
        }

        // Chỉ GV chủ bài mẫu được chấm lại bài nộp của khóa mình; bài thường không có gì để chấm.
        if (user.role !== 'GV') {
            throw new ApiException(ResponseCode.NOT_ACCESS, 'Permission denied');
        }
        const exercise = post.exerciseId
            ? await this.prisma.post.findUnique({ where: { id: post.exerciseId } })
            : null;
        if (!exercise) {
            throw new ApiException(ResponseCode.INVALID_PARAMETER_VALUE, 'Post is not an assignment submission');
        }
        if (exercise.ownerId !== user.id) {
            throw new ApiException(ResponseCode.NOT_ACCESS, 'Permission denied');
        }

        await this.restartGrading(post);
        return {};
    }

    private async restartGrading(post: Pick<Post, 'id' | 'ownerId' | 'exerciseId' | 'gradingStatus'>, videosChanged = false) {
        const postId = post.id;

        const gradingMode = resolveGradingMode(
            this.configService?.get<string>('GRADING_MODE') ?? process.env.GRADING_MODE,
        );

        if (gradingMode === 'server') {
            if (this.activeGradingPosts.has(postId)) {
                if (post.gradingStatus === GRADING_STATUS.GRADING) return;
                throw new ApiException(ResponseCode.ACTION_DONE_PREVIOUSLY, 'Grading is still finishing; retry shortly');
            }
            // Atomically claim the submission before removing a previous failure comment.
            // A completed grade is retained unless its input video has been replaced.
            const allowedStatuses: string[] = [GRADING_STATUS.NONE, GRADING_STATUS.PENDING, GRADING_STATUS.FAILED];
            if (videosChanged) allowedStatuses.push(GRADING_STATUS.DONE);
            const claimed = await this.prisma.$transaction(async (transaction) => {
                const result = await transaction.post.updateMany({
                    where: { id: postId, isLocked: false, gradingStatus: { in: allowedStatuses } },
                    data: { gradingStatus: GRADING_STATUS.GRADING, gradingError: null, gradedAt: null },
                });
                if (result.count !== 1) return false;
                await transaction.comment.deleteMany({ where: { postId, authorId: SYSTEM_BOT_USER_ID } });
                return true;
            });
            if (!claimed) return;
            // Re-trigger grading in background
            this.triggerPoseGrading(postId).catch((err) => {
                console.error('[PoseGrade] Background regrade failed:', err);
            });
        } else {
            await this.prisma.comment.deleteMany({ where: { postId, authorId: SYSTEM_BOT_USER_ID } });
            // Chế độ client: đưa bài về hàng chờ để phần mềm PC chấm lại
            await this.prisma.post.update({
                where: { id: postId },
                data: {
                    gradingStatus: GRADING_STATUS.PENDING,
                    gradingError: null,
                    gradingResultFile: null,
                    gradedAt: null,
                },
            });
            this.eventsGateway?.sendToUser(post.ownerId, 'grading_task', {
                post_id: postId,
                exercise_id: post.exerciseId ?? '',
            });
        }
    }

    async getListReports(token: string, indexStr: string, countStr: string) {
        const adminUser = await this.prisma.user.findFirst({ where: { token } });
        if (!adminUser || adminUser.role !== 'GV') {
            throw new ApiException(ResponseCode.NOT_ACCESS, 'Permission denied');
        }
        if (adminUser.status === 'LOCKED') {
            throw new ApiException(ResponseCode.ACCOUNT_LOCKED, 'Account is locked');
        }

        const index = parseInt(indexStr, 10);
        const count = parseInt(countStr, 10);

        if (isNaN(index) || isNaN(count) || index < 0 || count <= 0) {
            throw new ApiException(ResponseCode.INVALID_PARAMETER_VALUE, 'Invalid parameters');
        }

        const reports = await this.prisma.report.findMany({
            skip: index,
            take: count,
            orderBy: { createdAt: 'desc' },
            include: {
                user: { select: { id: true, username: true, avatar: true } },
                post: { select: { id: true, content: true, media: true } },
            },
        });

        if (reports.length === 0) {
            throw new ApiException(ResponseCode.NO_DATA, 'No data');
        }

        return reports.map((r) => ({
            id: r.id,
            subject: r.subject,
            details: r.details,
            created: r.createdAt.toISOString(),
            reporter: {
                id: r.user.id,
                username: r.user.username,
                avatar: r.user.avatar,
            },
            post: {
                id: r.post.id,
                content: r.post.content,
                media: r.post.media.map((url) => this.mediaService.getProxiedUrl(url)),
            },
        }));
    }
}
