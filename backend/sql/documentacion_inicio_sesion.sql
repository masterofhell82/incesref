WITH section AS (
    INSERT INTO master.documentation_section (name, slug, sort_order)
    VALUES ('Acceso al sistema', 'acceso-al-sistema', 1)
    ON CONFLICT (slug) DO NOTHING
    RETURNING id
), selected_section AS (
    SELECT id FROM section
    UNION ALL
    SELECT id FROM master.documentation_section WHERE slug = 'acceso-al-sistema'
    LIMIT 1
)
INSERT INTO master.documentation_article (
    section_id,
    title,
    slug,
    content,
    sort_order
)
SELECT
    selected_section.id,
    'Iniciar sesión y abrir la documentación',
    'iniciar-sesion-y-abrir-la-documentacion',
    $markdown$
## Accede a tu cuenta

1. Abre la página de **Inicio de sesión**.
2. Escribe tu nombre de usuario y contraseña.
3. Pulsa **Login**.

Si los datos son correctos, el sistema abrirá el panel principal.

![Formulario de inicio de sesión de INCES](http://localhost:3030/static/uploads/documentation/inicio-sesion.png)

## Abre la documentación

Desde el panel, selecciona **Documentación** en el menú lateral. Allí encontrarás las guías disponibles organizadas por sección.

En la página de documentación puedes usar **Volver al panel** para regresar. Si tu sesión expiró, inicia sesión nuevamente para continuar.

## Si no puedes iniciar sesión

- Comprueba que completaste ambos campos.
- Si aparece **Usuario o contraseña inválidos**, verifica los datos e inténtalo otra vez.
- No compartas tu contraseña con otras personas.
$markdown$,
    1
FROM selected_section
ON CONFLICT (slug) DO NOTHING;
