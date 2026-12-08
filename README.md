# Clyk

## Web y aplicación

- [Web de Clyk](web/index.html). La carpeta [`web/`](web/) contiene la copia completa del borrador web, con Clyk Map, el catálogo y las reservas de prueba. El borrador publicado está en [Vercel](https://clyk-web-draft.vercel.app/) y se despliega desde la rama [`draft/clyk-web`](https://github.com/jdmolina12/clyk/tree/draft/clyk-web).
- [Prototipo de la aplicación](index.html). Su entrada sigue en la raíz del repositorio.

Ambas versiones se pueden abrir con un servidor HTTP estático. Usa `/` para probar la aplicación y `/web/` para probar la web desde `main`.

## Prototipo de la aplicación

Abrir mediante un servidor HTTP estático o Vercel. No necesita build ni credenciales.

## Recorrido
- Registro obligatorio de prueba mediante nombre, correo ficticio y provincia. Inicio de sesión simulado por correo previamente registrado. No introducir información real: no es autenticación segura.
- Catálogo ficticio de lavados, llantas y baterías en las diez provincias.
- Ofertas con descuentos, selección de vehículo, fecha y horario, solicitud local y cancelación.
- Perfil editable, vehículo y cálculo de próximo lavado, preguntas frecuentes y cierre de sesión.
- Datos separados por correo de prueba en localStorage; no se envían a servidores.

## Integraciones
Google Sheets y Drive no se conectan en esta versión. Se conserva el código previo de Apps Script como referencia, sin cargarlo ni usarlo desde la interfaz nueva. No hay pagos, mensajes ni reservas reales.

## Pruebas manuales pendientes
Verificar en preview Vercel a 320, 375, 390, 768, 1024 y 1440 px: registro, recarga, inicio de sesión, cambio de provincia, búsqueda, filtros, promociones, solicitud futura, duplicados, cancelación, edición de perfil y cierre de sesión. No usar el prototipo para producción hasta implementar autenticación real, backend y validación de disponibilidad.
