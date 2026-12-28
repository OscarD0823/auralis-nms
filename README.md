# Auralis NMS

Editor de guardados y gestor de mods para No Man’s Sky en Windows, desarrollado bajo el nombre de **OscarD0823**.

## Abrir el hangar

Ejecuta **Auralis NMS.exe** desde la carpeta de la compilación portátil. Sus archivos de la misma carpeta forman parte de la aplicación. En **Hangar → Ver demostración** puedes recorrer el editor con datos de ejemplo.

Para abrir tus archivos, usa **Buscar perfiles** o **Abrir guardado**. En Steam para PC, los perfiles suelen estar en `%APPDATA%\HelloGames\NMS`. Puedes cargar a la vez una partida y el archivo `accountdata.hg` de su cuenta. Si la partida contiene un contexto de expedición compatible, el selector del editor permite trabajar en ese contexto.

| Sección | Operaciones |
| --- | --- |
| Recompensas | Añadir drops de Twitch y recompensas de expediciones por separado, por expedición o en lote. El catálogo inicial contiene 435 drops y 293 entradas de las expediciones 1 a 23. Las ediciones son sobre el registro local de recompensas del juego. |
| Naves | Editar nombre, clase y semilla. Usar variantes Calamar y Royal si ya tienes una nave de familia Exótica. Cambiar cabina, alas y demás piezas compatibles cuando la nave tiene datos de fabricación. |
| Corbetas | Editar las piezas de una corbeta existente, mover piezas en tres ejes e importar o exportar su plano. Las sustituciones de módulos se eligen dentro de la categoría de la pieza. La importación necesita una corbeta de destino ya construida. |
| Fragatas | Editar nombre, semilla, rasgos y estadísticas de las fragatas que pertenecen a la flota del carguero. |
| Mods | Instalar ZIP o carpetas de recursos, activar y desactivar mods, desinstalarlos y recuperarlos. |

## Guardar los cambios

Los formularios actualizan primero un borrador. **Guardar copia JSON** exporta el documento entero y conserva la precisión de sus identificadores numéricos. **Aplicar al archivo** está disponible para orígenes JSON compatibles y archivos HG de texto independientes. Esa operación comprueba si el origen cambió desde que se abrió y guarda su contenido anterior. Los respaldos están en **Configuración → Abrir respaldos**.

Los guardados HG con bloques LZ4 y los archivos HG de texto acompañados de metadatos se trabajan mediante exportación JSON. Las recompensas de expedición se guardan como recompensas desbloqueadas. El progreso de los hitos y la finalización en el terminal de la expedición son operaciones del juego.

## Administrar mods

En **Mods**, elige la carpeta de instalación que contiene `Binaries/NMS.exe` y `GAMEDATA/PCBANKS`. Auralis despliega los recursos como una carpeta por mod en `GAMEDATA/MODS`, el formato de Worlds Part II y versiones posteriores. Puedes instalar un ZIP de un solo mod o seleccionar su carpeta extraída. Para paquetes antiguos PAK, busca la edición moderna publicada por el autor del mod.

Si el juego tiene la carga global desactivada, **Habilitar carga** respalda y actualiza `Binaries/SETTINGS/GCMODSETTINGS.MXML`. Desactivar o desinstalar retira la carpeta de `MODS`. Las copias recuperables quedan en `GAMEDATA/.auralis-nms`. **Recuperar** devuelve el mod en estado desactivado para que puedas decidir cuándo usarlo. Las operaciones de escritura se hacen con el juego cerrado.

## Actualizar el catálogo

El catálogo de lanzamiento usa como referencia el parche **7.16**. **Configuración → Importar catálogo** acepta un catálogo Auralis de esquema 1 o un `Rewards.json` extraído para la nueva versión del juego. Indica la versión al importar un `Rewards.json`. Ese formato actualiza las recompensas. El catálogo de esquema 1 también transporta las piezas de fabricación, los módulos de corbeta y las semillas.

Para preparar un catálogo distribuible desde las tablas JSON de una nueva compilación, usa el script de este repositorio. Los dos últimos argumentos son opcionales. Usa un nombre nuevo para la salida. Comprueba el resultado antes de incorporarlo como `app/catalog/default.json` en una versión de Auralis.

```powershell
npm run catalog:build -- 7.16 Rewards.json catalogo-7.16.json "Ship Customisation.json" Corvette.json
```

Si un parche cambia la estructura de los guardados, verifica las claves de `app/catalog/fields.json` y los contratos en `app/core/save.cjs` y `app/core/fleet.cjs` con una copia representativa. [Historial oficial de parches](https://www.nomanssky.com/release-log/)

## Desarrollo en Windows

Requiere Node.js 22.12 o posterior. La aplicación se ejecuta localmente. Desde el proyecto puedes iniciar la interfaz, verificar el núcleo, ejecutar la prueba de escritorio y generar la carpeta portátil `dist/Auralis NMS-win32-x64`.

```powershell
npm ci
npm start
npm test
npm run test:desktop
npm run package:win
```

La verificación incluida usa guardados de ejemplo y una instalación de mods de prueba. La referencia de los formatos y la procedencia de los datos están en [NOTICE.md](NOTICE.md).
