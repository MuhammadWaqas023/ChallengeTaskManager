import { IsString, IsOptional, IsEnum, IsNotEmpty } from 'class-validator';
import { CreateTaskDto as ICreateTaskDto, TaskStatus } from 'shared-types';

export class CreateTaskDto implements ICreateTaskDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(TaskStatus)
  status: TaskStatus;
}
