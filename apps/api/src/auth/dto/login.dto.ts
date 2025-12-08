import { IsEmail, IsString, MinLength } from 'class-validator';
import { LoginDto as ILoginDto } from 'shared-types';

export class LoginDto implements ILoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(1)
  password: string;
}

