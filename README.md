# 🪐 Órbita

Un cosmos compartido en una pantalla grande. Cada persona escanea un QR, lanza su planeta con el dedo y lo ve orbitar, junto a los de todos los demás, con gravedad simulada en vivo. Hecho en 90 minutos para el Supabase Builder Day.

## Direcciones

| Quién | Dónde |
|---|---|
| Pantalla grande (tablet), con poderes | https://atenphysicist.github.io/orbita/#dios |
| Pantalla grande, solo mirar | https://atenphysicist.github.io/orbita/ |
| Celular | https://atenphysicist.github.io/orbita/play.html |

Deja abierta **una sola** pantalla en `#dios`: es la que registra las muertes, guarda los poderes y avisa cuando aparece vida.

## Cómo jugar

1. **Escanea** el QR, ponle nombre a tu planeta y elige un color.
2. **Lánzalo** como una honda: toca el mapa, arrastra hacia atrás y suelta. La línea punteada muestra si quedará en órbita, caerá al sol o se perderá en el espacio.
3. **Hazlo vivir** en la zona habitable (el anillo verde). Con 10 s seguidos aparece 🌊 agua; con 20 s, 🦠 microbios; con 35 s, 🌿 plantas; con 50 s, 🐾 animales. Si sale por mucho rato, pierde la vida.
4. **Esquiva** con 🚀 Impulso, una vez cada 5 segundos.
5. Cuando muera, el celular explica la ciencia de lo que pasó, y puedes **reencarnar**.

Quien maneja `#dios` puede desatar una 💥 supernova, abrir un 🕳️ agujero negro, lanzar ☄️ meteoritos o dar una ✨ bendición.

## Cómo usa Supabase

- **Auth anónima:** celulares y tablet entran con `signInAnonymously()`. Nadie crea una cuenta, pero cada planeta queda ligado a su dueño mediante `auth.uid()`.
- **Database con RLS:** las políticas son para usuarios autenticados.

  | Tabla | Guarda |
  |---|---|
  | `planets` | Cada planeta: nombre, color, posición y velocidad de lanzamiento |
  | `events` | Cada poder usado |
  | `records` | Cada muerte: cuánto vivió el planeta y por qué murió |

- **Realtime, `postgres_changes`:** un INSERT en `planets` hace aparecer el planeta en la pantalla grande; los de `events` y `records` llevan los avisos y la muerte a los celulares.
- **Realtime, Broadcast:** para lo que no hace falta guardar.

  | Canal | Evento | Sentido |
  |---|---|---|
  | `orbita` | `impulse` | Del celular a la pantalla grande |
  | `orbita-vida-<id>` | `life` | De la pantalla grande al dueño del planeta |

  Los celulares envían por HTTP, sin suscribirse a `orbita`. Así nadie recibe los impulsos de los demás y se gastan muchos menos mensajes.

## Por dentro

HTML, CSS y JavaScript puro con módulos ES: sin frameworks ni build. La física usa un integrador leapfrog con paso de 1/120 s, y los choques conservan el momento.

```bash
node test-physics.js
```
