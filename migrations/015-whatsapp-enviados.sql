-- WhatsApp: cuándo se le mandó la invitación y el recordatorio a cada invitado desde el panel.
-- Antes se guardaba solo en el navegador; así se ve igual desde cualquier celular o computadora. Vacío = todavía no.
ALTER TABLE guests ADD COLUMN invite_sent_at TEXT;
ALTER TABLE guests ADD COLUMN reminder_sent_at TEXT;
