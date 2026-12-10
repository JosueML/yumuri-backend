import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from './decorators/current-user.decorator';
import type { UsuarioAutenticado } from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
import { Roles } from './decorators/roles.decorator';
import { ChangePasswordDto } from './dto/change-password.dto';
import { TODOS_LOS_ROLES } from './roles';
import { LoginDto } from './dto/login.dto';
import { AuthService } from './auth.service';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  // Máximo 5 intentos de login por minuto y por IP, para frenar ataques de fuerza bruta.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiTooManyRequestsResponse({ description: 'Demasiados intentos de login' })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto);
  }

  @Get('me')
  @ApiBearerAuth()
  @Roles(...TODOS_LOS_ROLES)
  @ApiOperation({ summary: 'Datos del usuario autenticado' })
  async me(@CurrentUser() actor: UsuarioAutenticado) {
    const user = await this.authService.findById(actor.id);
    if (!user) throw new NotFoundException('Usuario no encontrado');
    return user;
  }

  @Patch('me/password')
  @ApiBearerAuth()
  @Roles(...TODOS_LOS_ROLES)
  // Limitado para que un token robado no sirva para adivinar la contraseña actual.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Cambiar la contraseña propia' })
  @ApiNoContentResponse({ description: 'Contraseña actualizada' })
  async changePassword(
    @CurrentUser() actor: UsuarioAutenticado,
    @Body() dto: ChangePasswordDto,
  ): Promise<void> {
    await this.authService.changePassword(actor.id, dto);
  }
}
