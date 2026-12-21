import { ApiTags } from '@nestjs/swagger';
import { Controller, Post } from '@nestjs/common';
import { SearchService } from './search.service.ts';

@ApiTags('search')
@Controller('search')
export class SearchController {
    constructor(private readonly searchService: SearchService) {}

    @Post('sync-all')
    async syncAll() {
        return this.searchService.syncAll();
    }
}
