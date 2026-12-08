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
