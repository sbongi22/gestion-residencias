import type { CorreoRepository } from './correo.repository';
import type { Correo, MailSender } from './mail-sender';

/** Envío para la demo local: sin internet ni SMTP. Guarda el correo y lo imprime en consola. */
export class DemoMailSender implements MailSender {
  readonly transporte = 'DEMO' as const;

  constructor(
    private readonly repositorio: CorreoRepository,
    private readonly mostrarEnConsola = true,
  ) {}

  async enviar(correo: Correo): Promise<void> {
    await this.repositorio.guardar(correo, this.transporte);
    if (this.mostrarEnConsola) {
      console.log(
        [
          '',
          '──────── Correo (demo) ────────',
          `Para:   ${correo.para}`,
          `Asunto: ${correo.asunto}`,
          correo.enlace ? `Enlace: ${correo.enlace}` : null,
          '───────────────────────────────',
        ]
          .filter(Boolean)
          .join('\n'),
      );
    }
  }
}
