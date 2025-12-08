import { IsString, IsOptional, IsEnum, IsNumber } from 'class-validator';
import { ReorderTaskDto as IReorderTaskDto } from 'shared-types';

export class ReorderTaskDto implements IReorderTaskDto {
  @IsString({ message: 'taskId must be a string' })
  taskId!: string;

  @IsOptional()
  @IsString({ message: 'targetTaskId must be a string' })
  targetTaskId?: string;

  @IsOptional()
  @IsEnum(['before', 'after'], { message: 'position must be either "before" or "after"' })
  position?: 'before' | 'after';

  @IsOptional()
  @IsNumber({}, { message: 'newPosition must be a number' })
  newPosition?: number;
}
