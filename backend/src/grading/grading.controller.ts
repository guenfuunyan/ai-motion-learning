import { ApiTags } from '@nestjs/swagger';
import { ApiMultipart } from '../common/swagger.ts';
import {
    Body,
    Controller,
    Get,
    Header,
    HttpCode,
    HttpStatus,
    Param,
    Post,
    UploadedFile,
    UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import 'multer';
import { GradingService } from './grading.service.ts';
import {
    GetGradingReportDto,
    GetGradingResultDto,
    GetGradingTasksDto,
    GetTeacherPoseDto,
    SetTeacherPoseDto,
    SubmitGradingResultDto,
} from './grading.dto.ts';
import { ApiResponse } from '../common/dto/api-response.dto.ts';

const MB = 1024 * 1024;

@ApiTags('grading')
@Controller()
export class GradingController {
    constructor(private readonly gradingService: GradingService) {}

    @Post('get_grading_tasks')
    @HttpCode(HttpStatus.OK)
    async getGradingTasks(@Body() body: GetGradingTasksDto) {
        const result = await this.gradingService.getGradingTasks(
            body.token,
            body.index,
            body.count,
        );
        return ApiResponse.success(result);
    }

    @Post('get_teacher_pose')
    @HttpCode(HttpStatus.OK)
    async getTeacherPose(@Body() body: GetTeacherPoseDto) {
        const result = await this.gradingService.getTeacherPose(body.token, body.id);
        return ApiResponse.success(result);
    }

    @Post('set_teacher_pose')
    @HttpCode(HttpStatus.OK)
    @ApiMultipart(SetTeacherPoseDto, 'pose_file')
    @UseInterceptors(FileInterceptor('pose_file', { limits: { fileSize: 50 * MB } }))
    async setTeacherPose(
        @Body() body: SetTeacherPoseDto,
        @UploadedFile() file?: Express.Multer.File,
    ) {
        const result = await this.gradingService.setTeacherPose(
            body.token,
            body.id,
            body.time_series_poses,
            file,
        );
        return ApiResponse.success(result);
    }

    @Post('submit_grading_result')
    @HttpCode(HttpStatus.OK)
    @ApiMultipart(SubmitGradingResultDto, 'result_zip')
    @UseInterceptors(FileInterceptor('result_zip', { limits: { fileSize: 100 * MB } }))
    async submitGradingResult(
        @Body() body: SubmitGradingResultDto,
        @UploadedFile() file?: Express.Multer.File,
    ) {
        const result = await this.gradingService.submitGradingResult(
            body.token,
            body.id,
            {
                status: body.status,
                score: body.score,
                detail_mistakes: body.detail_mistakes,
                error: body.error,
            },
            file,
        );
        return ApiResponse.success(result);
    }

    @Post('get_grading_report')
    @HttpCode(HttpStatus.OK)
    async getGradingReport(@Body() body: GetGradingReportDto) {
        const result = await this.gradingService.getGradingReport(body.token, body.id);
        return ApiResponse.success(result);
    }

    @Get('grading_images/:name')
    @Header('Cache-Control', 'private, max-age=86400')
    getReportImage(@Param('name') name: string) {
        return this.gradingService.getReportImage(name);
    }

    @Post('get_grading_result')
    @HttpCode(HttpStatus.OK)
    async getGradingResult(@Body() body: GetGradingResultDto) {
        return this.gradingService.getGradingResult(body.token, body.id);
    }
}
