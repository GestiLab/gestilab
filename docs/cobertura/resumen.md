# Cobertura de pruebas · GestiLab

Historia SCRUM-33. Corrida local del 6 de diciembre de 2026 sobre la rama con RF-10 (`rq01-base`, `0a3e361`):
`mvn clean verify` en cada servicio (JaCoCo) y `npm test -- --watch=false --coverage` en `cliente` (V8).
Todas las pruebas pasaron: 307 en `inventario-service`, 363 en `prestamos-service` (2 omitidas
por diseño) y 353 en `cliente`.

| Componente | Instrucciones / sentencias | Líneas | Ramas | Métodos / funciones |
|---|---:|---:|---:|---:|
| `inventario-service` | 2532/2596 (97,53 %) | 534/552 (96,74 %) | 198/220 (90,00 %) | 170/173 (98,27 %) |
| `prestamos-service` | 2944/3098 (95,03 %) | 700/739 (94,72 %) | 188/226 (83,19 %) | 204/209 (97,61 %) |
| `cliente` | 2259/2290 (98,65 %) | 1470/1481 (99,26 %) | 787/824 (95,51 %) | 323/329 (98,18 %) |

Cobertura de instrucciones de los paquetes `domain` (umbral de RQ-02: 70 %):
`inventario-service` 1070/1070 (100 %) y `prestamos-service` 1001/1055 (94,88 %).
Es un dato de apoyo; la medición formal de RQ-02 está en [docs/mediciones/rq-02](../mediciones/rq-02/README.md).

Los informes completos (JaCoCo XML y CSV, LCOV) los genera el CI en cada push a `main`, en el artefacto
`informes-cobertura` ([ejecución 47605441613](https://github.com/GestiLab/gestilab/actions/runs/47605441613)); GitHub los conserva por tiempo limitado, por eso este resumen queda en el repositorio.
SonarCloud los usa en el [análisis de calidad](https://sonarcloud.io/dashboard?id=GestiLab_gestilab).

Para repetirla, desde la raíz:

```bash
mvn -f inventario-service/pom.xml clean verify   # inventario-service/target/site/jacoco/
mvn -f prestamos-service/pom.xml clean verify    # prestamos-service/target/site/jacoco/
cd cliente && npm ci && npm test -- --watch=false --coverage   # cliente/coverage/
```
