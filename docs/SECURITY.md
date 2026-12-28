# Seguridad operativa de Clyk

El servidor exige identidad Firebase y perfil activo único. Cada acceso administrativo requiere además correo verificado, identidad configurada y una sesión de una hora vinculada a la llave de acceso. La primera activación requiere el código privado de esa persona. La invitación del programador solo permite activar la cuenta verificada configurada al registrar la primera llave. Una cuenta desactivada o un rol revocado con llave existente no se reactiva por este flujo.

## Operación

- Recuperar una contraseña desde /login. La aplicación exige de 15 a 128 caracteres. Mantener una política equivalente en el proveedor. El restablecimiento de contraseña por sí solo no reemplaza una llave.
- Antes de sustituir una llave perdida, verificar la identidad fuera de la aplicación, suspender el acceso, revocar sesiones, rotar el código y conservar trazabilidad. No borrar las hojas de credenciales como solución de soporte.
- Mantener los secretos privados en Vercel y restringir las cuentas con escritura sobre la hoja. No compartir credenciales del proveedor. Revisar los eventos backup_failed y audit_write_failed en los registros de Vercel.
- Los límites de la función y el rechazo de pruebas repetidas son por instancia. El firewall compartido registra excesos en los desafíos y la encuesta sin bloquearlos. El desafío de cálculo ayuda a frenar bots, sin asegurar que cada visitante sea humano.
- Las copias privadas diarias de Drive contienen los valores de las hojas, los rangos con nombre y las respuestas de encuestas. No incluyen los archivos binarios referenciados, Firebase Auth ni las configuraciones de los proveedores. Se comprueban la lectura cifrada y el resumen del archivo recibido en Drive. Conservar la clave también en una bóveda de recuperación autorizada. Probar scripts/recover.ps1 con una copia descargada, archivo de salida nuevo y ubicación restringida. Revisar la recuperación en entorno aislado antes de restaurar en producción. No se eliminan copias automáticamente sin una política de retención.
- Cada cambio requiere npm ci --ignore-scripts, node scripts/assets.mjs, npm test, npm audit y pruebas de interfaz. Dependabot propone actualizaciones semanales. Revisar y probar antes de integrar.
- La configuración corresponde a controles de acceso, registro, continuidad y privacidad. La certificación ISO y la evaluación SOC 2 requieren evidencia operativa y revisión independiente.
