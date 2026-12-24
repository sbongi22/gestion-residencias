import nodemailer, { type Transporter } from 'nodemailer';
import type { CorreoRepository } from './correo.repository';
import type { Correo, MailSender } from './mail-sender';

export interface ConfigSmtp {
  host: string;
  puerto: number;
  usuario?: string;
  clave?: string;
  remitente: string;
}

/** Envío real por SMTP (se activa con MAIL_TRANSPORTE=SMTP). También deja una copia en la base. */
export class SmtpMailSender implements MailSender {
  readonly transporte = 'SMTP' as const;
  private readonly transportador: Transporter;

  constructor(
    private readonly config: ConfigSmtp,
    private readonly repositorio: CorreoRepository,
  ) {
    this.transportador = nodemailer.createTransport({
      host: config.host,
      port: config.puerto,
      secure: config.puerto === 465,
      auth: config.usuario ? { user: config.usuario, pass: config.clave } : undefined,
    });
  }

  async enviar(correo: Correo): Promise<void> {
    await this.transportador.sendMail({
      from: this.config.remitente,
      to: correo.para,
      subject: correo.asunto,
      text: correo.texto,
      html: correo.html,
    });
    await this.repositorio.guardar(correo, this.transporte);
  }
}
