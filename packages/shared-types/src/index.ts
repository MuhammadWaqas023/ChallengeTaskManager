// Task Status Enum
export enum TaskStatus {
  TODO = 'TODO',
  IN_PROGRESS = 'IN_PROGRESS',
  DONE = 'DONE',
}

// Task DTOs
export interface CreateTaskDto {
  title: string;
  description?: string;
  status: TaskStatus;
}

export interface UpdateTaskDto {
  title?: string;
  description?: string;
  status?: TaskStatus;
}

export interface TaskDto {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  position: number;
  userId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ReorderTaskDto {
  taskId: string;
  targetTaskId?: string;
  position?: 'before' | 'after';
  newPosition?: number;
}

// Auth DTOs
export interface LoginDto {
  email: string;
  password: string;
}

export interface RegisterDto {
  email: string;
  password: string;
  name: string;
}

export interface UserDto {
  id: string;
  email: string;
  name: string;
  createdAt: Date;
}

export interface AuthResponseDto {
  accessToken: string;
  user: UserDto;
}

