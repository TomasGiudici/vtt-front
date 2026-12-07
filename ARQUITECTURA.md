# Arquitectura de Cielo Gris VTT

La SPA usa React, TypeScript, Vite, React Konva, Tailwind CSS y Zustand. El modo local usa IndexedDB. El modo con sesión consume la API para personajes, fichas PDF, mapas y combates.

## Dependencias y responsabilidades

- `app/` conecta la sesión, la navegación y las funcionalidades. `main.tsx` selecciona el modo de ejecución.
- `features/board/domain/` define los modelos, geometría, movimiento y compatibilidad con datos existentes. Las pruebas se ejecutan sin React ni Konva.
- `features/board/components/` dibuja el lienzo y sus controles. `hooks/useBoardCamera.ts` controla el encuadre, el zoom y el paneo. `state/` contiene la selección y el ciclo de guardado. `persistence/` conserva IndexedDB y el registro local de imágenes.
- `features/encounters/` contiene el contrato HTTP y la conversión de los combates entre API y tablero. `features/maps/` gestiona el catálogo y la subida de imágenes.
- `features/characters/` gestiona la lista y la edición. `features/character-sheet/` separa la carga del documento, los widgets por página, el borrador con autoguardado y el contrato HTTP.
- `shared/` contiene componentes, estilos y servicios independientes de las funcionalidades. El cliente HTTP centraliza la sesión. La caché de archivos privados se limpia cuando se cierra la sesión.

El tablero acepta callbacks de persistencia. La composición conecta esos callbacks con la API en modo autenticado. Los componentes reutilizables de imágenes reciben un lector local cuando el tablero necesita resolver recursos de IndexedDB.

## Modelo

`Combat` guarda el mapa, la escala en pies por píxel y las fichas. `BoardMap` guarda el recurso y las dimensiones de su superficie en píxeles internos. Cada `Token` guarda su posición central X/Y y los datos de movimiento. El diámetro de todas las fichas se deriva de 5 pies y de la escala del mapa. Los identificadores de imagen permiten guardar los binarios aparte. La cámara, la calibración en curso y el permiso temporal para reubicar fichas pertenecen a la interfaz.

Konva transforma coordenadas del mapa a coordenadas de pantalla con una cámara común. Mapa, indicadores y fichas se dibujan en capas independientes. La calibración divide los pies ingresados por la distancia euclidiana en píxeles del mapa. El radio del alcance divide los pies restantes por esa misma escala. Durante el arrastre, los destinos fuera del radio se proyectan al borde del círculo. Al confirmar un movimiento, el dominio calcula el costo en pies y actualiza la posición y el gasto juntos.

Al leer un combate anterior, la migración convierte las posiciones de casilla al centro visible de cada ficha, deriva la escala de los pies por casilla que tenía el mapa. El movimiento consumido empieza en cero. El siguiente guardado escribe el modelo actualizado en IndexedDB.

