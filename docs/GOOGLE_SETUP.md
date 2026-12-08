# Clyk — configuración Google (fase 1)

## Google Cloud
1. Crear un proyecto independiente CLYK en https://console.cloud.google.com/.
2. Activar Google Sheets API y Google Drive API.
3. Crear una cuenta de servicio dedicada, sin roles globales de editor del proyecto. Compartir únicamente la hoja con su correo como editor.
4. Para fotos usar una unidad compartida de Google Workspace con permisos de escritura para la cuenta de servicio. Las cuentas de servicio no tienen cuota propia de Drive y no pueden ser propietarias de archivos. Si solo existe Mi unidad personal, usar OAuth de una cuenta propietaria desde el servidor, con consentimiento y almacenamiento seguro del refresh token.
5. Crear un proyecto Firebase vinculado y habilitar Authentication con correo/contraseña. Configurar dominios autorizados y verificación de correo.

## Vercel (Production únicamente)
Configurar los siguientes valores desde Settings > Environment Variables, nunca en GitHub:
- GOOGLE_SERVICE_ACCOUNT_JSON: JSON privado de la cuenta de servicio.
- GOOGLE_SHEETS_SPREADSHEET_ID: identificador de la hoja.
- GOOGLE_DRIVE_FOLDER_ID: identificador de carpeta en unidad compartida.
- FIREBASE_PROJECT_ID: identificador del proyecto Firebase.
- FIREBASE_WEB_API_KEY: clave web de Firebase (no sustituye la validación de identidad).
- CLYK_PUBLIC_ORIGIN: origen HTTPS oficial.

Los nombres Firebase son el contrato previsto para la siguiente fase, no una integración activa. Si se utiliza OAuth para Drive se definirán variables específicas en esa fase.

## Esquema propuesto
Crear pestañas Users, Businesses, Categories, Vehicles, Services, Bookings, Favorites, Offers, Images y AuditLogs. Usar IDs estables y UID de Firebase para identificar propietarios. No almacenar contraseñas ni tokens en Sheets. Escribir valores con RAW para evitar fórmulas introducidas por usuarios. Las operaciones de reserva concurrentes necesitan control de consistencia; no usar Sheets como garantía transaccional.

## Seguridad y despliegue
- Acceso Google solo desde servidor, con autorización por propietario y rol.
- Fotos privadas por defecto; entrega controlada por el servidor, límites de tamaño y tipo.
- No activar registros reales hasta verificar Firebase, persistencia y permisos.
- PR con [deploy] en título y descripción. Solo main despliega a producción; sin Preview.
- Verificar commit publicado y rutas oficiales tras integrar. No alterar encuesta ni interfaz existente en esta fase.

## Criterios pendientes
Verificar credenciales y lectura/escritura de hoja, capacidad de subir y leer una foto privada, autenticación y sesiones. Este documento no activa servicios ni crea recursos externos.
