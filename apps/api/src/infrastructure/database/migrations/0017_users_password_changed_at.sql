-- Cuándo cambió la contraseña por última vez. NULL = nunca cambió (cuentas existentes).
-- JwtAuthGuard y el gateway de Socket.IO rechazan los tokens emitidos ANTES de esta hora: así,
-- cuando el admin restablece una contraseña, las sesiones abiertas con la anterior se cierran.
-- La escribe la API con la hora de Node (no CURRENT_TIMESTAMP) para compararla con el `iat` del JWT.
ALTER TABLE users ADD COLUMN password_changed_at DATETIME(3) NULL AFTER pepper_version;
