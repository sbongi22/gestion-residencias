/** Un correo listo para enviar. */
export interface Correo {
  para: string;
  asunto: string;
  texto: string;
  html?: string;
  /** Link de activación/recuperación (se muestra clickeable en "Correos enviados (demo)"). */
  enlace?: string;
  usuarioId?: number;
}

/**
 * Patrón Strategy: el envío de correo queda detrás de esta interfaz.
 * DEMO lo guarda en la base y lo muestra en consola; SMTP lo envía de verdad.
 */
export interface MailSender {
  readonly transporte: 'DEMO' | 'SMTP';
  enviar(correo: Correo): Promise<void>;
}
