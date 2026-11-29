# Clyk

Marketplace piloto de servicios automotrices en Panamá.

## Desarrollo
Servir el directorio por HTTP (por ejemplo `python3 -m http.server 8000`). No requiere build. La geolocalización en producción requiere HTTPS.

## Catálogo Google Sheets
1. Crear un proyecto en Google Apps Script y copiar google-apps-script/Code.gs.
2. Ejecutar setupClyk como propietario, autorizar Sheets y Drive. Se crean una hoja privada y una carpeta privada. Consultar el registro para sus enlaces.
3. Completar Negocios: id único, nombre, zona, coordenadas, precios numéricos, horarios HH:mm separados por coma, descuento y casilla activo TRUE. Configurar WHATSAPP en propiedades del script con número internacional sin +.
4. Implementar como aplicación web ejecutada como propietario, accesible públicamente solo para el catálogo público. No introducir información privada en las columnas publicadas.
5. Copiar URL /exec en catalogUrl de config.js. Verificar que GET devuelve JSON y que la web puede leerlo desde su origen.
6. Mantener hoja y carpeta privadas; no publicar credenciales.

## Alcance
El catálogo remoto es de solo lectura. Las solicitudes siguen siendo borradores locales y confirmación manual por WhatsApp; la pestaña Solicitudes aún no recibe escrituras. Drive se prepara como almacenamiento, pero falta integración de carga y entrega de archivos. Llantas y baterías siguen próximas. Sin URL se muestran datos de demostración claramente identificados.

## Verificación pendiente
Probar a 320, 375, 390, 768, 1024 y 1440 px; navegación, búsqueda, ubicación aceptada/denegada, estados vacíos, horarios Panamá, WhatsApp, recordatorios y catálogo con/sin red. No se ha ejecutado prueba visual ni integración real en esta revisión.
