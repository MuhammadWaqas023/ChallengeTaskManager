import { IsString, IsOptional, IsEnum } from 'class-validator';
import { UpdateTaskDto as IUpdateTaskDto, TaskStatus } from 'shared-types';

export class UpdateTaskDto implements IUpdateTaskDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(TaskStatus)
  @IsOptional()
  status?: TaskStatus;
}
