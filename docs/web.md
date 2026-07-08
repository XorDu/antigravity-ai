# Documentación del Frontend Web

El frontend del sistema Antigravity AI es una aplicación web interactiva de alto rendimiento desarrollada con **React**, **Next.js** y **Three.js / React Three Fiber**.

---

## 1. Arquitectura y Stack Tecnológico
* **Framework principal**: Next.js (App Router) con TypeScript.
* **Estilos**: Tailwind CSS para diseño futurista responsive.
* **Componentes de Animación**: Framer Motion.
* **Gráficos 3D**: Three.js integrado con `@react-three/fiber` y `@react-three/drei`.
* **Soporte Multi-idioma**: Diccionarios en formato JSON (Español/Inglés) con enrutamiento de Next.js en `/[lang]`.

---

## 2. Optimizaciones Críticas de Rendimiento (GPU/CPU)
Para evitar que los gráficos 3D ralenticen el sistema del usuario final, se implementaron optimizaciones premium en el componente `NeuralCore.tsx` y `ParticleField.tsx`:

### A. Frameloop por Visibilidad (Visibility Change)
El renderizador 3D detecta automáticamente si el usuario ha cambiado de pestaña o ha minimizado el navegador. Cuando la pestaña no es visible, el `frameloop` de Canvas cambia a `"never"`, deteniendo por completo el consumo de GPU/CPU de la escena:
```typescript
const [isVisible, setIsVisible] = useState(true)
useEffect(() => {
  const onVisibility = () => setIsVisible(document.visibilityState === 'visible')
  document.addEventListener('visibilitychange', onVisibility)
  return () => document.removeEventListener('visibilitychange', onVisibility)
}, [])

// En el render del Canvas:
frameloop={isVisible ? 'always' : 'never'}
```

### B. Frame Throttling (Frecuencia Limitada a 30 FPS)
Para no saturar la GPU a 60hz/120hz innecesariamente, las actualizaciones del shader de partículas y la rotación global de la escena se limitaron para ejecutarse cada 2 frames (~30 FPS equivalentes):
```typescript
const frameRef = useRef(0)
useFrame((state) => {
  frameRef.current++
  if (frameRef.current % 2 !== 0) return // Limitar actualizaciones a frames impares

  const t = state.clock.elapsedTime
  materialRef.current.uniforms.uTime.value = t
  // ...
})
```

### C. Reducción de Carga de Partículas y DPR Adaptativo
* Las partículas del campo neuronal fueron reducidas de `2000` a `1400` en Desktop, y de `800` a `600` en dispositivos móviles.
* El Device Pixel Ratio (DPR) se limitó a un máximo de `1.2` en desktop (evitando resoluciones excesivas que degraden la velocidad de refresco) y `0.75` en móviles.

---

## 3. Interfaz del Chat y Autoscroll Inteligente (`ChatMessages.tsx` y `page.tsx`)
Para solucionar el bug de scroll inestable durante la generación en tiempo real, se diseñó un scroll condicional inteligente:
* **Scroll al enviar**: Cuando el usuario envía un mensaje nuevo, la ventana realiza un scroll automático hasta abajo con comportamiento suave (`behavior: "smooth"`).
* **Scroll durante streaming**: Mientras la IA está escribiendo en tiempo real, solo se realiza scroll si el usuario está cerca del final de la página (umbral de `< 120px` del fondo). Si el usuario hace scroll hacia arriba para leer código previo, la pantalla no se desplazará a la fuerza, permitiendo una lectura fluida.

---

## 4. Panel de Administración de Licencias (`/admin`)
El panel administrativo permite una gestión interactiva y robusta de las licencias del sistema:
* **Acceso Protegido**: Requiere la clave maestra de administrador (`ADMIN_KEY`).
* **Visualización de Planes**: Identificación clara de planes V1, V2 y V3.
* **Monitoreo de IPs y Sesiones**: Muestra la IP del último acceso registrado de cada licencia y el conteo de sesiones activas en tiempo real.
* **Control de Consumo**: Muestra barras de progreso dinámicas que cambian de color (verde/naranja/rojo) según el porcentaje de consumo de tokens mensuales respecto al límite establecido.
* **Acciones en Caliente**: Generar nuevas claves asociadas a un plan y email, activar, desactivar o eliminar permanentemente licencias (CORS DELETE habilitado).
