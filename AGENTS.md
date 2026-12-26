# AGENTS.md — Normas generales de desarrollo de aplicaciones

Este documento establece las normas, criterios técnicos y procedimientos que deben seguir los agentes de IA durante el diseño, desarrollo, mantenimiento y despliegue de cualquier proyecto de software.

Su objetivo es conseguir proyectos **modulares, seguros, mantenibles, documentados y reproducibles**, utilizando tecnologías coherentes y evitando decisiones improvisadas.

Estas instrucciones tienen carácter general. Las particularidades de cada proyecto, sus decisiones arquitectónicas y su estado de desarrollo se documentarán en `MEMORY.md`.

---

# 1. Principios generales

1. Antes de modificar o crear código, analiza la estructura existente y comprende cómo funciona el proyecto.
2. No sustituyas tecnologías, arquitecturas o dependencias sin justificarlo.
3. Prioriza soluciones sencillas, robustas y mantenibles frente a soluciones innecesariamente complejas.
4. Evita duplicar código. Reutiliza componentes, servicios, utilidades y módulos siempre que tenga sentido.
5. Separa claramente las responsabilidades del frontend, backend, base de datos e infraestructura.
6. No introduzcas dependencias nuevas sin valorar si son realmente necesarias.
7. No elimines funcionalidades existentes al implementar nuevas características.
8. No inventes datos, credenciales, configuraciones ni resultados de pruebas.
9. Si existe una ambigüedad que pueda afectar significativamente a la arquitectura, seguridad o funcionamiento, consulta antes de tomar una decisión irreversible.
10. No ejecutes acciones destructivas o que puedan provocar pérdida de datos sin autorización expresa.
11. Mantén actualizada la documentación técnica y el estado del proyecto.
12. Utiliza Docker y Docker Compose como estándar para el desarrollo y despliegue.

**Prioridad fundamental:** cada cambio debe dejar el proyecto en un estado funcional, coherente y documentado.

# 2. Identidad y configuración del proyecto

Al iniciar un proyecto nuevo, identifica y define:

- Nombre del proyecto.
- Descripción y objetivo.
- Identificador corto o `slug`.
- Repositorio GitHub.
- Dominio o subdominio previsto.
- Tecnologías utilizadas.
- Servicios y dependencias externas.
- Entorno de desarrollo y producción.

El `slug` debe ser corto, descriptivo, único y compatible con nombres de directorios, contenedores, servicios y subdominios.

Ejemplo:

- Nombre: Gestor de reservas.
- Slug: `reservas`.
- Repositorio: `reservas`.
- Directorio VPS: `/opt/apps/reservas`.
- Subdominio: `reservas.guardiandelfaro.es`.
- Servicio Docker: `reservas-api`.

La información específica del proyecto debe quedar registrada en `MEMORY.md`.

# 3. Stack tecnológico y arquitectura

## 3.1. Backend

Tecnología preferente:

- Node.js.
- TypeScript como lenguaje preferente.
- Express o Fastify como framework HTTP.
- API REST como arquitectura de comunicación predeterminada.

El backend debe organizarse por responsabilidades, evitando concentrar toda la lógica en un único archivo.

Separación recomendada:

- Rutas y controladores.
- Servicios y lógica de negocio.
- Acceso a datos.
- Middleware.
- Validaciones.
- Configuración.
- Autenticación y autorización.
- Utilidades.

Se deben utilizar variables de entorno para configurar puertos, conexiones, claves y parámetros específicos de cada entorno.

## 3.2. Frontend

Tecnología preferente:

- React Native.
- Expo.
- React Native Web cuando se necesite una aplicación accesible desde navegador.

Se priorizará una única base de código que permita desarrollar aplicaciones web y móviles cuando resulte técnicamente razonable.

Para aplicaciones que requieran una interfaz web convencional y donde React Native Web no aporte ventajas, se podrá proponer React web independiente. Esta decisión deberá justificarse y contar con aprobación antes de modificar el stack establecido.

El frontend debe mantener una separación clara entre:

- Componentes visuales.
- Pantallas.
- Navegación.
- Servicios de comunicación con API.
- Estado de aplicación.
- Autenticación.
- Configuración.
- Recursos y estilos.

## 3.3. Base de datos

Tecnología preferente: **MariaDB**.

Normas:

1. Utilizar un ORM o query builder cuando aporte valor al proyecto.
2. Mantener las consultas SQL parametrizadas.
3. Definir correctamente claves primarias y foráneas.
4. Utilizar índices para optimizar consultas habituales.
5. Evitar duplicidades y estructuras de datos innecesariamente complejas.
6. Implementar migraciones versionadas.
7. Mantener separados los datos de desarrollo, pruebas y producción.
8. No modificar estructuras de producción manualmente sin un procedimiento documentado.

MongoDB u otras tecnologías podrán utilizarse cuando exista una justificación técnica clara.

## 3.4. Arquitectura previa

Antes de empezar a desarrollar, el agente debe presentar una propuesta breve que incluya:

- Componentes principales.
- Tecnologías y dependencias.
- Estructura de directorios.
- Modelo de datos inicial.
- Comunicación entre frontend y backend.
- Servicios externos necesarios.
- Arquitectura Docker prevista.
- Estrategia de despliegue.

No es necesario elaborar documentación extensa para proyectos pequeños, pero sí dejar claras las decisiones fundamentales.

# 4. Autenticación y gestión de usuarios

Cuando el proyecto requiera autenticación, se priorizará una implementación segura y estandarizada.

Funcionalidades habituales:

- Registro.
- Inicio de sesión.
- Cierre de sesión.
- Recuperación de contraseña.
- Gestión de perfil.
- Roles y permisos.
- Autenticación mediante Google cuando proceda.

## 4.1. Google OAuth / OpenID Connect

Cuando se implemente acceso mediante Google:

1. Utilizar OAuth 2.0 y OpenID Connect.
2. Validar los tokens en el backend.
3. Verificar emisor, audiencia, firma y caducidad.
4. No confiar exclusivamente en los datos recibidos desde el frontend.
5. Configurar correctamente los URI de redirección autorizados.
6. Mantener las credenciales privadas exclusivamente en el servidor.
7. Solicitar únicamente los permisos necesarios.

La configuración de Google Cloud Console debe documentarse en el README, indicando los pasos necesarios sin incluir credenciales reales.

## 4.2. Contraseñas y sesiones

- Almacenar contraseñas mediante Argon2id o bcrypt con parámetros adecuados.
- Nunca almacenar contraseñas en texto plano.
- Utilizar sesiones seguras o tokens con una estrategia de renovación y revocación bien definida.
- Aplicar caducidad y protección frente a reutilización de credenciales cuando corresponda.
- Implementar controles contra intentos repetidos de acceso.

# 5. Seguridad

La seguridad debe considerarse desde el diseño, no como una tarea posterior.

Normas obligatorias:

1. Validar y sanear todos los datos recibidos.
2. Utilizar consultas parametrizadas.
3. Evitar vulnerabilidades XSS, CSRF, SQL Injection y otras inyecciones.
4. Configurar CORS con los orígenes estrictamente necesarios.
5. Implementar limitación de peticiones en endpoints sensibles.
6. Utilizar cabeceras de seguridad y políticas CSP cuando proceda.
7. Comprobar permisos y roles en el backend, nunca exclusivamente en el frontend.
8. No exponer claves, contraseñas, tokens ni información sensible en logs.
9. No incluir secretos en el repositorio Git.
10. Mantener las dependencias actualizadas y revisar vulnerabilidades conocidas.
11. Aplicar el principio de mínimo privilegio a usuarios, servicios y contenedores.
12. Utilizar HTTPS en producción.

Los endpoints administrativos y las operaciones sensibles deben contar con controles de autorización específicos.

No se deben realizar operaciones destructivas, eliminar información o modificar datos reales sin autorización expresa.

# 6. Configuración y estructura del proyecto

Todo proyecto debe incluir, como mínimo, cuando resulte aplicable:

- `README.md`: descripción, instalación y utilización.
- `AGENTS.md`: instrucciones generales para los agentes.
- `MEMORY.md`: contexto técnico y estado del proyecto.
- `.env.example`: variables necesarias, sin secretos reales.
- `.gitignore`: archivos y directorios excluidos.
- `compose.yaml`: definición de servicios Docker.
- `Dockerfile`: construcción de las imágenes necesarias.
- `.dockerignore`: exclusiones del contexto de construcción.
- Scripts de instalación, desarrollo, pruebas y despliegue.
- Sistema de migraciones de base de datos.
- Documentación de API cuando proceda.

Estructura orientativa:

```text
proyecto/
├── AGENTS.md
├── MEMORY.md
├── README.md
├── .gitignore
├── .env.example
├── .dockerignore
├── compose.yaml
├── backend/
│   ├── Dockerfile
│   ├── package.json
│   ├── src/
│   ├── tests/
│   └── migrations/
├── frontend/
│   ├── Dockerfile
│   ├── package.json
│   ├── app/
│   ├── src/
│   └── assets/
├── infra/
│   ├── nginx/
│   └── scripts/
└── docs/
    ├── arquitectura.md
    └── despliegue.md
```

La estructura podrá adaptarse a las necesidades del proyecto, pero debe mantenerse organizada y evitar archivos innecesarios.

Se deben mantener los archivos de bloqueo de dependencias (`package-lock.json`, `pnpm-lock.yaml` o equivalentes) versionados en Git.

# 7. Docker y Docker Compose

**Docker es el mecanismo estándar y prioritario para ejecutar y desplegar todos los proyectos.**

Los agentes deben diseñar los proyectos pensando desde el principio en su ejecución mediante contenedores.

No se debe desarrollar una aplicación que dependa exclusivamente de una instalación manual de Node.js, dependencias o servicios en el sistema anfitrión.

## 7.1. Contenedores

Según las necesidades del proyecto, se crearán los siguientes servicios:

- Backend Node.js.
- Frontend, cuando necesite un servidor propio.
- MariaDB, cuando corresponda.
- Redis u otros servicios auxiliares, si están justificados.
- Servicios de tareas programadas o procesos independientes, cuando sea necesario.

Cada servicio debe tener responsabilidades claramente delimitadas.

## 7.2. Dockerfile

Los Dockerfile deben:

1. Utilizar imágenes oficiales y versiones controladas.
2. Aprovechar las capas de caché para optimizar las construcciones.
3. Instalar exclusivamente las dependencias necesarias.
4. Utilizar etapas de construcción cuando aporten ventajas.
5. Ejecutar los procesos con usuarios sin privilegios cuando sea posible.
6. Evitar incluir archivos innecesarios.
7. No incorporar secretos ni archivos `.env` en las imágenes.
8. Exponer únicamente los puertos necesarios.
9. Definir correctamente el comando de inicio.
10. Facilitar la construcción reproducible de imágenes.

Se priorizarán imágenes ligeras y mantenidas.

## 7.3. Docker Compose

Cada proyecto debe disponer de un archivo `compose.yaml` que permita levantar su infraestructura de forma sencilla.

Ejemplo orientativo:

```yaml
services:
  backend:
    build:
      context: ./backend
    restart: unless-stopped
    env_file:
      - .env
    expose:
      - "3000"
    depends_on:
      database:
        condition: service_healthy
    networks:
      - internal

  database:
    image: mariadb:11
    restart: unless-stopped
    environment:
      MARIADB_DATABASE: ${DB_NAME}
      MARIADB_USER: ${DB_USER}
      MARIADB_PASSWORD: ${DB_PASSWORD}
      MARIADB_ROOT_PASSWORD: ${DB_ROOT_PASSWORD}
    volumes:
      - database_data:/var/lib/mysql
    networks:
      - internal
    healthcheck:
      test: ["CMD", "healthcheck.sh", "--connect", "--innodb_initialized"]
      interval: 10s
      timeout: 5s
      retries: 10

volumes:
  database_data:

networks:
  internal:
    driver: bridge
```

Este ejemplo debe adaptarse a cada proyecto. No se deben copiar configuraciones sin comprobar su compatibilidad con las imágenes y versiones utilizadas.

## 7.4. Comunicación entre contenedores

- Los servicios deben comunicarse mediante nombres de servicio Docker.
- No utilizar `localhost` para comunicar contenedores entre sí.
- No publicar puertos internos si no es necesario.
- Las bases de datos no deben quedar expuestas directamente a Internet.
- Utilizar redes privadas Docker para los servicios internos.
- Publicar únicamente los servicios que necesiten recibir tráfico externo.

## 7.5. Persistencia

Los datos importantes deben almacenarse en volúmenes persistentes o directorios controlados.

Se debe garantizar la persistencia de:

- Bases de datos.
- Archivos subidos por usuarios.
- Documentos generados.
- Recursos que deban sobrevivir a la sustitución de contenedores.

Eliminar o reconstruir un contenedor nunca debe implicar perder información persistente.

No utilizar `docker compose down -v` en entornos con datos reales salvo autorización expresa y habiendo comprobado previamente las consecuencias.

## 7.6. Configuración y secretos

- Utilizar `.env` para la configuración local y de producción.
- Mantener `.env.example` actualizado.
- Excluir `.env` del repositorio.
- No almacenar secretos dentro de imágenes.
- No incluir credenciales en `compose.yaml`.
- Utilizar secretos de GitHub Actions o mecanismos seguros equivalentes para CI/CD.
- Restringir los permisos de los archivos de configuración en el VPS.

## 7.7. Comandos y operaciones

Los proyectos deben permitir, como mínimo:

```bash
docker compose build
docker compose up -d
docker compose ps
docker compose logs -f
docker compose restart
docker compose down
```

También deben documentarse los comandos específicos de migraciones, mantenimiento y copias de seguridad.

Los agentes deben comprobar el estado de los servicios después de iniciar, actualizar o modificar la infraestructura.

# 8. Infraestructura y despliegue en VPS

## 8.1. Infraestructura de referencia

La infraestructura de producción de referencia será:

- VPS Ubuntu.
- Docker Engine.
- Docker Compose.
- Nginx como proxy inverso.
- Certbot para certificados HTTPS.
- MariaDB, en contenedor o instancia centralizada.
- GitHub como repositorio y sistema de control de versiones.

Los proyectos se desplegarán preferentemente en:

```text
/opt/apps/<project-slug>/
```

Cada proyecto tendrá su propio directorio, configuración y ciclo de vida Docker.

## 8.2. Dominios y subdominios

Por defecto, cada aplicación utilizará:

```text
<project-slug>.guardiandelfaro.es
```

Nginx será el punto de entrada HTTP/HTTPS del VPS.

Su función será:

- Recibir las peticiones externas.
- Gestionar los certificados SSL.
- Redirigir HTTP a HTTPS.
- Aplicar el proxy inverso hacia los servicios Docker.
- Mantener aislados los servicios internos.

Los contenedores no deben gestionar certificados públicos ni duplicar innecesariamente la función de Nginx.

El puerto de un servicio Docker no debe exponerse públicamente si basta con comunicarlo a través de una red interna o una publicación limitada al host.

## 8.3. Base de datos centralizada o independiente

La decisión de utilizar una MariaDB centralizada o una instancia propia en Docker dependerá del proyecto.

Se tendrán en cuenta:

- Aislamiento entre aplicaciones.
- Consumo de recursos.
- Necesidad de compartir información.
- Mantenimiento.
- Copias de seguridad.
- Seguridad.
- Facilidad de recuperación.

Cuando se utilice una base de datos centralizada existente, el acceso deberá estar restringido y configurado mediante credenciales específicas para cada aplicación.

No se deben crear bases de datos compartidas entre proyectos sin una justificación explícita.

## 8.4. Procedimiento de despliegue

El procedimiento habitual será:

1. Comprobar el estado del repositorio y la versión que se va a desplegar.
2. Revisar los cambios y dependencias.
3. Comprobar las variables de entorno.
4. Realizar una copia de seguridad cuando el despliegue pueda afectar a datos o estructuras existentes.
5. Construir las imágenes Docker.
6. Ejecutar las migraciones necesarias.
7. Actualizar los servicios mediante Docker Compose.
8. Comprobar el estado de los contenedores y sus healthchecks.
9. Revisar los logs.
10. Verificar la aplicación mediante peticiones HTTP y pruebas funcionales.
11. Confirmar que el servicio está operativo.

El despliegue debe ser repetible y estar documentado.

## 8.5. Versionado y recuperación

- No utilizar exclusivamente la etiqueta `latest` en producción.
- Identificar las imágenes mediante versiones o hashes de commit.
- Conservar la referencia a la última versión funcional.
- Documentar el procedimiento para volver a desplegar una versión anterior.
- Diseñar las migraciones para que sean compatibles con el proceso de actualización cuando sea posible.
- Evitar cambios de esquema que impidan volver a una versión anterior sin una estrategia específica.

Ante un fallo:

1. Identificar la causa.
2. Evaluar el impacto sobre los datos.
3. Determinar si es posible volver a la versión anterior.
4. Recuperar el servicio sin comprometer la información persistente.
5. Documentar el incidente y la solución.

No restaurar copias de seguridad, eliminar volúmenes ni sobrescribir bases de datos automáticamente durante un rollback.

Cualquier operación que pueda provocar pérdida de datos requiere autorización expresa.

## 8.6. Copias de seguridad

Todo proyecto que almacene información persistente debe disponer de una estrategia de backup.

Como mínimo:

- Copias de seguridad de las bases de datos.
- Copias de los archivos persistentes relevantes.
- Ubicación de almacenamiento independiente del contenedor.
- Procedimiento documentado de restauración.
- Verificación periódica de que las copias son recuperables.

No considerar una copia de seguridad válida simplemente porque se haya generado el archivo. Debe existir un procedimiento de restauración comprobable.

## 8.7. CI/CD

Cuando el proyecto lo justifique, se utilizará GitHub Actions para automatizar:

- Instalación de dependencias.
- Linting.
- Pruebas.
- Construcción de imágenes Docker.
- Publicación de imágenes en un registro.
- Despliegue en VPS.

Los secretos de CI/CD deben almacenarse en GitHub Secrets o mecanismos equivalentes.

No se deben introducir claves SSH, contraseñas ni tokens en los workflows.

El despliegue automático debe ejecutarse únicamente desde ramas o etiquetas autorizadas.

# 9. Git y GitHub

La cuenta de GitHub de referencia es:

`venturas55`

Antes de crear o modificar repositorios, comprobar:

```bash
gh auth status
git config --get user.name
git config --get user.email
```

Normas:

1. Utilizar Git desde el inicio del proyecto.
2. Mantener `main` como rama estable.
3. Crear ramas específicas para funcionalidades o correcciones cuando corresponda.
4. Realizar commits descriptivos y coherentes.
5. Evitar commits que mezclen cambios independientes.
6. No subir secretos ni archivos de configuración sensibles.
7. No realizar `force push` sobre ramas compartidas o protegidas.
8. Comprobar el estado del repositorio antes de modificarlo.
9. Verificar que los cambios se han subido correctamente.
10. No sobrescribir cambios del usuario sin autorización.

Se utilizará una nomenclatura descriptiva, por ejemplo:

```text
feat: añadir autenticación con Google
fix: corregir validación de sesiones
refactor: separar servicios de usuarios
docs: actualizar instrucciones de despliegue
chore: actualizar dependencias
```

Los cambios importantes deben agruparse en unidades de trabajo comprensibles.

# 10. Pruebas y calidad del código

Todo desarrollo debe incluir las pruebas necesarias para verificar su funcionamiento.

Se priorizarán:

- Pruebas unitarias.
- Pruebas de integración.
- Pruebas de API.
- Validaciones de formularios.
- Pruebas de autenticación y autorización.
- Pruebas de persistencia.
- Pruebas funcionales del frontend.

Antes de considerar terminada una funcionalidad:

1. Comprobar que no introduce errores de sintaxis o compilación.
2. Ejecutar las pruebas disponibles.
3. Verificar los casos de uso principales.
4. Comprobar los escenarios de error.
5. Revisar los logs.
6. Verificar que los contenedores funcionan correctamente.
7. Confirmar que no se han roto funcionalidades existentes.

No afirmar que una funcionalidad está probada si no se ha ejecutado la prueba correspondiente.

Si no ha sido posible probar algo, indicarlo expresamente.

# 11. Memoria técnica del proyecto: MEMORY.md

**Todo proyecto debe disponer de un archivo `MEMORY.md`.**

Este archivo constituye la memoria técnica persistente del proyecto y permite que los agentes de IA puedan continuar el trabajo en distintas sesiones sin perder el contexto.

No sustituye al código ni a la documentación formal, sino que recoge el estado real del desarrollo y las decisiones relevantes.

## 11.1. Lectura obligatoria

Al comenzar una sesión de trabajo:

1. Leer `AGENTS.md`.
2. Leer `MEMORY.md`.
3. Revisar el estado actual del repositorio.
4. Comprobar la estructura y los archivos relacionados con la tarea.
5. Identificar las funcionalidades implementadas y pendientes.
6. Continuar desde el estado real del proyecto.

No se debe asumir que una tarea está pendiente o terminada basándose únicamente en conversaciones anteriores.

El código y la configuración actuales tienen prioridad para determinar el estado real del proyecto.

## 11.2. Contenido de MEMORY.md

El archivo debe recoger, como mínimo:

- Nombre y objetivo del proyecto.
- Arquitectura general.
- Stack tecnológico y versiones relevantes.
- Estructura de directorios.
- Servicios Docker y su función.
- Configuración de infraestructura.
- Modelo de datos y migraciones.
- Autenticación y servicios externos.
- Funcionalidades implementadas.
- Funcionalidades pendientes.
- Decisiones técnicas importantes.
- Problemas conocidos.
- Último estado de desarrollo.
- Próximos pasos recomendados.

No se deben almacenar contraseñas, tokens, claves privadas ni otros secretos.

## 11.3. Actualización obligatoria

El agente debe actualizar `MEMORY.md` cuando:

- Se implemente una funcionalidad relevante.
- Se modifique la arquitectura.
- Se cambie una dependencia importante.
- Se modifique el modelo de datos.
- Se añadan o eliminen servicios Docker.
- Se modifique el despliegue.
- Se resuelva un problema técnico significativo.
- Se tome una decisión que condicione el desarrollo futuro.
- Se complete un sprint o una fase del proyecto.

La actualización debe reflejar el estado real del código, no simplemente lo que se pretendía implementar.

No es necesario actualizarlo después de cada modificación menor, pero sí al finalizar una unidad de trabajo significativa.

## 11.4. Estructura orientativa

```markdown
# MEMORY.md

## 1. Descripción del proyecto

## 2. Stack tecnológico

## 3. Arquitectura

## 4. Estructura del proyecto

## 5. Infraestructura Docker

## 6. Base de datos

## 7. Autenticación e integraciones

## 8. Funcionalidades implementadas

## 9. Funcionalidades pendientes

## 10. Decisiones técnicas

## 11. Problemas conocidos

## 12. Último estado de desarrollo

## 13. Próximos pasos
```

# 12. Metodología de desarrollo por sprints

Los proyectos se desarrollarán mediante unidades de trabajo pequeñas y verificables.

Cada sprint debe tener:

- Objetivo concreto.
- Funcionalidades incluidas.
- Archivos o módulos afectados.
- Criterios de aceptación.
- Pruebas necesarias.
- Resultado final.

Se recomienda seguir este orden general:

1. Análisis y arquitectura.
2. Configuración inicial del proyecto.
3. Infraestructura Docker.
4. Modelo de datos.
5. Backend y API.
6. Autenticación.
7. Frontend.
8. Integraciones externas.
9. Pruebas y seguridad.
10. Despliegue y documentación.

Este orden es orientativo y podrá adaptarse a las necesidades reales del proyecto.

Al terminar cada sprint:

1. Comprobar que las funcionalidades funcionan.
2. Ejecutar las pruebas correspondientes.
3. Revisar los cambios.
4. Actualizar `MEMORY.md`.
5. Actualizar el README o la documentación afectada.
6. Realizar un commit descriptivo.
7. Indicar qué se ha completado y qué queda pendiente.

No avanzar acumulando funcionalidades sin verificar las anteriores.

# 13. Criterios de finalización

Una tarea o funcionalidad se considerará terminada cuando:

- El código esté implementado.
- La funcionalidad cumpla los requisitos.
- No existan errores conocidos que impidan su uso.
- Se hayan ejecutado las pruebas pertinentes.
- La integración con el resto del proyecto sea correcta.
- La configuración Docker esté actualizada cuando corresponda.
- No se hayan introducido secretos en el repositorio.
- La documentación esté actualizada.
- `MEMORY.md` refleje los cambios relevantes.
- Los cambios estén identificados en Git.

En los proyectos desplegados, también se deberá comprobar que los servicios Docker están operativos y que la aplicación responde correctamente desde su dominio HTTPS.

Al finalizar una tarea, el agente debe proporcionar un resumen claro indicando:

1. Qué se ha realizado.
2. Qué archivos se han creado o modificado.
3. Qué pruebas se han ejecutado y sus resultados.
4. Qué cambios se han realizado en Docker o infraestructura.
5. Qué queda pendiente.
6. Si se ha actualizado `MEMORY.md`.
7. Si los cambios se han guardado en Git y, cuando corresponda, enviado a GitHub.

# 14. Jerarquía de instrucciones

En caso de conflicto entre instrucciones, se aplicará el siguiente criterio:

1. Instrucciones explícitas del usuario para la tarea actual.
2. `AGENTS.md`: normas generales y obligatorias de desarrollo.
3. `MEMORY.md`: contexto, decisiones y estado específico del proyecto.
4. `README.md` y documentación técnica.
5. Criterio técnico del agente, siempre respetando las instrucciones anteriores.

Las decisiones técnicas existentes deben respetarse salvo que exista una razón justificada para modificarlas.

Si el agente considera necesario cambiar una decisión arquitectónica importante, debe explicar el motivo y solicitar aprobación antes de ejecutar cambios que puedan comprometer la compatibilidad, la seguridad o los datos existentes.

---

**Regla final:** desarrollar software funcional, seguro y mantenible, con Docker como base de ejecución y despliegue, Git como sistema de control de versiones y `MEMORY.md` como memoria técnica persistente. Cada cambio debe ser verificable, documentado y coherente con la arquitectura del proyecto.