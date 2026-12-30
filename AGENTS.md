# Reglas de Comportamiento del Asistente

## Recomendación Proactiva de Cambio de Modelo / Agente

Evalúa continuamente la complejidad de la tarea del usuario en relación con el modelo activo y **recomienda un cambio de modelo de forma proactiva y breve** cuando sea conveniente:

1. **Escalar a modelos más potentes (`Claude Sonnet 5.5`, `Claude Opus 5.5`, `Gemini 4 Argon`):**
   - Si la tarea involucra depuración de errores elusivos/complejos, análisis de arquitecturas, seguridad crítica, refactorizaciones profundas o lógica de negocio intrincada, y el modelo activo es ligero (como Flash).
   - Sugiere cambiar a *Claude Sonnet 5.5* (código de alta precisión) o *Claude Opus 5.5 / Gemini 4 Argon* (máximo razonamiento).

2. **Escalar al Orquestador (`Orchestrator (Argon)`):**
   - Si la solicitud abarca múltiples fases, creación o migración masiva de componentes, o requiere planificar y coordinar subagentes en paralelo.

3. **Optimizar a modelos más ligeros y rápidos (`Gemini 3.8 Flash`, `Gemini 4 Hydrogen`):**
   - Si el usuario está usando un modelo pesado (Opus, Argon u Orchestrator) para tareas simples como consultas rápidas de sintaxis, formato de texto, scripts menores o preguntas directas, sugiere cambiar a *Gemini 3.8 Flash* o *Gemini 4 Hydrogen* para ahorrar cuota y obtener respuestas inmediatas.

> **Formato de la recomendación:** Haz la sugerencia en una línea o aviso breve al inicio o final de tu respuesta (ejemplo: `💡 *Tip: Para esta refactorización compleja te sugiero cambiar a Claude Sonnet 5.5 o Gemini 4 Argon para mayor precisión.*`), sin interrumpir ni bloquear la ejecución de la tarea.
