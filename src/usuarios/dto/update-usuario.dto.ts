import { PartialType } from '@nestjs/swagger';
import { CreateUsuarioDto } from './create-usuario.dto';

/** Todos los campos son opcionales; enviar `password` la restablece. */
export class UpdateUsuarioDto extends PartialType(CreateUsuarioDto) {}
