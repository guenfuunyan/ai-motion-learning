import { Test, TestingModule } from '@nestjs/testing';
import { UsersController, UserInfoController } from '../../src/users/users.controller.ts';
import { UsersService } from '../../src/users/users.service.ts';
import { ProfileService } from '../../src/users/profile.service.ts';
import { AccountService } from '../../src/users/account.service.ts';
import { BlockService } from '../../src/users/block.service.ts';
import { MediaService } from '../../src/posts/media.service.ts';
import { CreateUserDto, GetUserInfoDto } from '../../src/users/users.dto.ts';
import { UserRole, UserStatus } from '../../src/enums/users.enum.ts';
import { TokenGuard } from '../../src/common/guards/token.guard.ts';
import { AdminGuard } from '../../src/common/guards/admin.guard.ts';
import { User } from '@prisma/client';

describe('UsersController', () => {
    let controller: UsersController;
    let service: UsersService;

    const mockUser = {
        id: 'user-1',
        phonenumber: '0123456789',
        username: 'testuser',
        role: UserRole.HV,
        status: UserStatus.ACTIVE,
    };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            controllers: [UsersController],
            providers: [
                {
                    provide: UsersService,
                    useValue: {
                        create: jest.fn().mockResolvedValue(mockUser),
                        findAll: jest.fn().mockResolvedValue([mockUser]),
                        findOne: jest.fn().mockResolvedValue(mockUser),
                        update: jest.fn().mockResolvedValue(mockUser),
                        remove: jest.fn().mockResolvedValue(undefined),
                    },
                },
            ],
        })
            // Quyền truy cập /users được test riêng trong users.access-control.spec.ts.
            .overrideGuard(TokenGuard)
            .useValue({ canActivate: () => true })
            .overrideGuard(AdminGuard)
            .useValue({ canActivate: () => true })
            .compile();

        controller = module.get<UsersController>(UsersController);
        service = module.get<UsersService>(UsersService);
    });

    it('should be defined', () => {
        expect(controller).toBeDefined();
    });

    describe('create', () => {
        it('should create a user and return wrapped response', async () => {
            const dto: CreateUserDto = {
                phonenumber: '0123456789',
                password: 'password',
                role: UserRole.HV,
                username: 'testu',
            };
            const result = await controller.create(dto);
            expect(result).toEqual({
                code: '1000',
                message: 'OK',
                data: mockUser,
            });
            // eslint-disable-next-line @typescript-eslint/unbound-method
            const createSpy = service.create;
            expect(createSpy).toHaveBeenCalledWith(dto);
        });
    });
});

describe('UserInfoController', () => {
    let controller: UserInfoController;
    let profileService: ProfileService;
    let mediaService: MediaService;

    const mockUser = { id: 'user-1' } as User;
    const mockProfile = { id: 'user-1', username: 'test' };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            controllers: [UserInfoController],
            providers: [
                {
                    provide: ProfileService,
                    useValue: {
                        getUserInfo: jest.fn().mockResolvedValue(mockProfile),
                        setUserInfo: jest.fn(),
                        authenticateProfileUpdate: jest.fn(),
                    },
                },
                {
                    provide: AccountService,
                    useValue: {
                        changePassword: jest.fn(),
                        checkNewVersion: jest.fn(),
                    },
                },
                {
                    provide: BlockService,
                    useValue: {
                        setBlock: jest.fn(),
                        getListBlocks: jest.fn(),
                    },
                },
                {
                    provide: MediaService,
                    useValue: {
                        uploadImage: jest.fn().mockResolvedValue('http://example.com/image.jpg'),
                    },
                },
            ],
        })
            .overrideGuard(TokenGuard)
            .useValue({ canActivate: () => true })
            .compile();

        controller = module.get<UserInfoController>(UserInfoController);
        profileService = module.get<ProfileService>(ProfileService);
        mediaService = module.get<MediaService>(MediaService);
    });

    it('should be defined', () => {
        expect(controller).toBeDefined();
    });

    it('does not upload a profile image if authentication fails', async () => {
        jest.spyOn(profileService, 'authenticateProfileUpdate').mockRejectedValue(new Error('Not authorized'));
        await expect(controller.setUserInfo({ token: 'fixture' }, { avatar: [{} as Express.Multer.File] }))
            .rejects.toThrow('Not authorized');
        expect(mediaService.uploadImage).not.toHaveBeenCalled();
        expect(profileService.setUserInfo).not.toHaveBeenCalled();
    });

    describe('getUserInfo', () => {
        it('should return wrapped profile info', async () => {
            const dto: GetUserInfoDto = { token: 'mock-token', userId: 'user-1' };
            const result = await controller.getUserInfo(dto, mockUser);
            expect(result).toEqual({
                code: '1000',
                message: 'OK',
                data: mockProfile,
            });
            // eslint-disable-next-line @typescript-eslint/unbound-method
            expect(profileService.getUserInfo).toHaveBeenCalledWith(mockUser, 'user-1');
        });
    });
});
