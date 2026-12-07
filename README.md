# Cielo Gris VTT

La [guía de configuración del sistema](../vvt-back/README.md) cubre cuentas, personajes, visor PDF, migraciones y almacenamiento en Supabase. Los comandos de abajo también sirven para usar el tablero local cuando todavía no configuraste Supabase.

Mesa de combate local para D&D 5e. Incluye las Ruinas de Valdren y cuatro fichas de ejemplo para probar la cámara, el movimiento libre y la medición.

## Arquitectura del frontend

La aplicación se organiza principalmente por funcionalidad. `src/app/` compone la sesión, la navegación y el flujo entre pantallas. `src/features/` reúne autenticación, personajes, fichas PDF, tablero, mapas y combates. `src/shared/` contiene controles reutilizables, el transporte HTTP, la carga de archivos e imágenes y los estilos comunes.

Colocá una pieza en `features/` si pertenece al flujo de una funcionalidad. Usá `shared/` para piezas reutilizables e independientes de los flujos. Cada feature guarda sus tipos y sus llamadas a la API. En el tablero, el dominio calcula geometría y movimiento, el hook de cámara controla zoom y paneo, y Zustand coordina el estado y el guardado.

Para sumar una pantalla de iniciativa en el futuro, ubicá su UI, tipos y llamadas en la funcionalidad de combates y componela desde `app/`. Si requiere una regla de ordenamiento reutilizable en ese flujo, probala como función pura dentro de la misma funcionalidad.

## Ejecutar localmente

Requiere Node.js 22.13 o posterior, con npm.

```bash
npm install
npm run dev
```

Abrí la URL que muestra Vite, normalmente http://localhost:5173.

```bash
npm test          # pruebas unitarias de distancia, alcance y coordenadas
npm run build     # verifica tipos y genera dist/
npm run preview   # sirve la compilación local
```

## Durante el combate

- Usá **Cargar mapa** para elegir una imagen e indicar el nombre, el ancho y el alto en pies. **Escala** permite configurar los pies por píxel. Con **C** podés calibrar la escala marcando dos puntos del mapa e ingresando la distancia real entre ellos.
- Creá un jugador, aliado o enemigo con **Nueva ficha**. Cada ficha ocupa 5 × 5 pies y su tamaño visual se calcula con la escala del mapa. Las propiedades se guardan al confirmar el campo con Enter o al salir de él. Podés mover la ficha desde los campos X e Y en píxeles del mapa.
- Hacé clic en una ficha para seleccionarla o arrastrala para moverla. El círculo muestra el movimiento restante y conserva su centro durante el arrastre. La ficha se detiene en el borde si llevás el cursor más lejos. Al soltarla, se confirma el destino y se descuenta la distancia recorrida.
- En **Propiedades**, usá **Reiniciar movimiento** para recuperar el alcance de esa ficha. **Reubicar fichas sin gastar movimiento** permite mover cualquier ficha sin límite y conserva el gasto acumulado. Se desactiva al recargar la página.
- Arrastrá el fondo con el botón izquierdo o usá el botón central del ratón para desplazar la vista. La rueda acerca o aleja sobre el puntero y el control de encuadre vuelve al mapa completo.
- La regla junto al zoom o el atajo **M** mide la distancia euclidiana entre dos puntos libres. Las etiquetas muestran un decimal y los cálculos conservan la precisión completa. **Esc** sale de la medición o la calibración y vuelve a la interacción normal.
- El combate y los archivos importados se guardan en IndexedDB, por navegador, perfil y origen. Abrí el mismo puerto para recuperar el progreso. Borrar los datos del sitio elimina el combate guardado.

La SPA utiliza IndexedDB en modo local. Con Supabase configurado, la sesión conecta las pantallas al backend, que guarda los datos y gestiona los archivos privados.

La [arquitectura](ARQUITECTURA.md) describe el modelo, la separación de responsabilidades y los puntos de extensión.

