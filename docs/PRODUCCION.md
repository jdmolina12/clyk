# Manual de producción de Clyk

## Estructura

| Ruta | Responsabilidad |
| --- | --- |
| `public/index.html` y `public/web/` | Portada, catálogo, mapas, reservas y recursos de la web |
| `public/app.html`, `public/manifest.json` y `public/app/` | Entrada, manifiesto, imágenes y código del prototipo |
| `public/shared/` | Geolocalización y datos comunes a web y app |
| `public/encuesta/` | Formulario y recursos de encuesta |
| `api/` | Funciones de servidor |
| `integrations/` | Integraciones históricas y Google Apps Script |
| `scripts/` | Mantenimiento del catálogo |
| `docs/` | Procedimientos y decisiones de producción |

## Flujo de tickets y despliegues

1. Registra en GitHub Issues cada cambio de producción con prioridad, alcance y criterios de aceptación. Los errores públicos con detalles internos tienen prioridad alta.
2. Crea un PR hacia `main` con el prefijo `[deploy]`, el ticket y las comprobaciones realizadas. Actualiza este manual en el mismo PR cuando cambien rutas o procedimientos.
3. Comprueba las rutas afectadas y las respuestas de error. Presenta mensajes útiles al visitante. Mantén trazas, nombres internos, datos de clientes y diagnósticos fuera de las respuestas públicas y de los tickets públicos.
4. Integrar el PR en `main` despliega directamente a producción. Las ramas de PR tienen los despliegues Git de Vercel desactivados.
5. Comprueba el commit publicado y las rutas afectadas en el dominio oficial antes de cerrar el ticket. Si el cambio falla, revierte el PR y verifica el despliegue de recuperación.

## Fichas informativas en Servicios

Las fichas informativas usan el estado `listed` en `Businesses` y en sus filas de `Services`. Vincula cada servicio con su comercio y con una categoría activa. Deja vacíos los precios y las duraciones sin confirmar. El catálogo público muestra estas fichas en la búsqueda y en el mapa cuando tienen coordenadas. Las reservas siguen usando servicios activos de comercios activos y verificados.

## Configuración de Vercel

- `CLYK_PUBLIC_ORIGIN` autoriza el origen del formulario oficial.
- `CLYK_SURVEY_STORAGE_ORIGIN` identifica el servicio actual de registro de encuestas.

Para conectar Google Sheets y Drive, confirmar primero el método de autenticación y la hoja y carpeta de destino. Si se usa una cuenta de servicio, cargar `GOOGLE_SERVICE_ACCOUNT_JSON` como variable sensible de servidor y configurar `GOOGLE_SHEETS_SPREADSHEET_ID` y `GOOGLE_DRIVE_FOLDER_ID`. Dar a esa identidad acceso solo a la hoja y carpeta necesarias. Los nombres son el contrato propuesto para la integración y se deben confirmar con quien la implemente. Cargar valores reales desde el panel de Vercel y mantener las credenciales fuera del repositorio y del cliente.

El flujo de cuenta actual usa perfiles de prueba locales y datos ficticios. La autenticación real requiere un proveedor de identidad y sesiones de servidor. Sheets y Drive quedan como integraciones de datos, separadas de la autenticación.
