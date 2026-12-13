import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common'
import { CurrentUser } from '../auth/session.decorators'
import type { User } from '../auth/user.entity'
import { CreateTopicDto } from './dto/create-topic.dto'
import { PublishTopicDto } from './dto/publish-topic.dto'
import { UpdateTopicDto } from './dto/update-topic.dto'
import type { Topic } from './topic.entity'
import { TopicsService } from './topics.service'

/**
 * The HTTP routes for topics. Request bodies are checked against the DTO classes by the
 * ValidationPipe (see validation/validation.options.ts) before these methods run.
 *
 * Only for signed-in people (401 otherwise), and each sees only their own topics.
 */
@Controller('topics')
export class TopicsController {
  constructor(private readonly topicsService: TopicsService) {}

  /** GET /api/topics: all topics from A to Z, each with how many words it has. */
  @Get()
  findAll(@CurrentUser() user: User): Promise<Topic[]> {
    return this.topicsService.findAll(user.id)
  }

  /** GET /api/topics/:id: one topic, or 404. */
  @Get(':id')
  findOne(@CurrentUser() user: User, @Param('id') id: string): Promise<Topic> {
    return this.topicsService.findOne(user.id, id)
  }

  /** POST /api/topics: creates a topic and answers 201 with it, or 409 when the name is taken. */
  @Post()
  create(@CurrentUser() user: User, @Body() body: CreateTopicDto): Promise<Topic> {
    return this.topicsService.create(user.id, body)
  }

  /**
   * PATCH /api/topics/:id: changes the fields that were sent and answers with the topic,
   * or 404, or 409 when the new name is taken.
   */
  @Patch(':id')
  update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: UpdateTopicDto,
  ): Promise<Topic> {
    return this.topicsService.update(user.id, id, body)
  }

  /**
   * DELETE /api/topics/:id: deletes the topic and answers 204 with no body, or 404.
   * The topic's words are kept, without a topic.
   */
  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: User, @Param('id') id: string): Promise<void> {
    return this.topicsService.remove(user.id, id)
  }

  /**
   * PUT /api/topics/:id/publication: shares the topic in the library (GET /api/library), or
   * changes its description and sharer's name there. Answers with the topic, or 404, or 400
   * when the topic has no words.
   */
  @Put(':id/publication')
  publish(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: PublishTopicDto,
  ): Promise<Topic> {
    return this.topicsService.publish(user.id, id, body)
  }

  /** DELETE /api/topics/:id/publication: takes the topic out of the library. Answers with it, or 404. */
  @Delete(':id/publication')
  unpublish(@CurrentUser() user: User, @Param('id') id: string): Promise<Topic> {
    return this.topicsService.unpublish(user.id, id)
  }
}
