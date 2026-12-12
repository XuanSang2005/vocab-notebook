import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDefined,
  IsIn,
  IsNotEmpty,
  IsString,
  ValidateNested,
} from 'class-validator'
import { MaxCharacters } from '../../validation/max-characters.decorator'
import { AGENT_LIMITS, AGENT_MESSAGES } from '../agent.rules'

/** One turn of the conversation. The rules are checked from the bottom one up. */
export class ChatMessageDto {
  @IsIn(['user', 'assistant'], { message: AGENT_MESSAGES.roleUnknown })
  role: 'user' | 'assistant'

  @MaxCharacters(AGENT_LIMITS.messageMax, { message: AGENT_MESSAGES.contentTooLong })
  @IsNotEmpty({ message: AGENT_MESSAGES.contentEmpty })
  @IsString({ message: AGENT_MESSAGES.contentNotText })
  content: string
}

/** The body of POST /api/agent/chat: the whole conversation so far, oldest first. */
export class ChatDto {
  @ValidateNested({ each: true })
  @Type(() => ChatMessageDto)
  @ArrayMaxSize(AGENT_LIMITS.messagesMax, { message: AGENT_MESSAGES.messagesTooMany })
  @ArrayMinSize(1, { message: AGENT_MESSAGES.messagesEmpty })
  @IsArray({ message: AGENT_MESSAGES.messagesNotList })
  @IsDefined({ message: AGENT_MESSAGES.messagesRequired })
  messages: ChatMessageDto[]
}
