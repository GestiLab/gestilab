# Cobertura de pruebas · GestiLab

Historia SCRUM-33. Corrida local del 6 de diciembre de 2026 sobre `main` (`a05b65d`):
`mvn clean verify` en cada servicio (JaCoCo) y `npm test -- --watch=false --coverage` en `cliente` (V8).
Todas las pruebas pasaron: 304 en `inventario-service`, 352 en `prestamos-service` (2 omitidas
por diseño) y 268 en `cliente`.

| Componente | Instrucciones / sentencias | Líneas | Ramas | Métodos / funciones |
|---|---:|---:|---:|---:|
| `inventario-service` | 2511/2575 (97,51 %) | 530/548 (96,72 %) | 188/210 (89,52 %) | 170/173 (98,27 %) |
| `prestamos-service` | 2848/3002 (94,87 %) | 678/717 (94,56 %) | 168/206 (81,55 %) | 200/205 (97,56 %) |
| `cliente` | 1531/1544 (99,15 %) | 1067/1071 (99,62 %) | 564/581 (97,07 %) | 251/252 (99,60 %) |

Cobertura de instrucciones de los paquetes `domain` (umbral de RQ-02: 70 %):
`inventario-service` 1049/1049 (100 %) y `prestamos-service` 924/978 (94,48 %).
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
