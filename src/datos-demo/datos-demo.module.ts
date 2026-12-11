import { Module } from '@nestjs/common';
import { ComidasModule } from '../comidas/comidas.module';
import { HabitacionesModule } from '../habitaciones/habitaciones.module';
import { ReservacionesModule } from '../reservaciones/reservaciones.module';
import { UsuariosModule } from '../usuarios/usuarios.module';
import { DatosDemoService } from './datos-demo.service';

@Module({
  imports: [
    ComidasModule,
    HabitacionesModule,
    ReservacionesModule,
    UsuariosModule,
  ],
  providers: [DatosDemoService],
  exports: [DatosDemoService],
})
export class DatosDemoModule {}
