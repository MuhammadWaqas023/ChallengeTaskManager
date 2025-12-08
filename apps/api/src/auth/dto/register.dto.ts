import { IsEmail, IsString, MinLength } from 'class-validator';
import { RegisterDto as IRegisterDto } from 'shared-types';

export class RegisterDto implements IRegisterDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(6)
  password: string;

  @IsString()
  @MinLength(1)
  name: string;
}

