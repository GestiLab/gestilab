# Cobertura de pruebas · GestiLab

Historia SCRUM-33. Corrida local del 6 de diciembre de 2026 sobre la rama con RF-10, las fechas reales de
entrega y devolución y el código de la unidad en la vista del auxiliar, ya fusionada con el PR #58:
`mvn clean verify` en cada servicio (JaCoCo) y `npm test -- --watch=false --coverage` en `cliente` (V8).
Todas las pruebas pasaron: 307 en `inventario-service`, 372 en `prestamos-service` (2 omitidas
por diseño) y 364 en `cliente`.

| Componente | Instrucciones / sentencias | Líneas | Ramas | Métodos / funciones |
|---|---:|---:|---:|---:|
| `inventario-service` | 2532/2596 (97,53 %) | 534/552 (96,74 %) | 198/220 (90,00 %) | 170/173 (98,27 %) |
| `prestamos-service` | 3032/3186 (95,17 %) | 716/755 (94,83 %) | 196/234 (83,76 %) | 209/214 (97,66 %) |
| `cliente` | 2303/2334 (98,67 %) | 1495/1506 (99,26 %) | 804/841 (95,60 %) | 327/333 (98,19 %) |

Cobertura de instrucciones de los paquetes `domain` (umbral de RQ-02: 70 %):
`inventario-service` 1070/1070 (100 %) y `prestamos-service` 1079/1133 (95,23 %).
Es un dato de apoyo; la medición formal de RQ-02 está en [docs/mediciones/rq-02](../mediciones/rq-02/README.md).

Los informes completos (JaCoCo XML y CSV, LCOV) los genera el CI en cada push a `main`, en el artefacto
[`informes-cobertura`](https://github.com/GestiLab/gestilab/actions/runs/47712561947/artifacts/16013284863) de la [ejecución 47712561947](https://github.com/GestiLab/gestilab/actions/runs/47712561947); GitHub lo conserva hasta el 5 de enero
de 2027, por eso este resumen queda en el repositorio. Ese artefacto es de `main` antes de RF-10 y de las fechas reales;
las cifras de la tabla son las de la corrida local descrita arriba, y el CI de la próxima ejecución sobre `main` las reemplazará.
SonarCloud los usa en el [análisis de calidad](https://sonarcloud.io/dashboard?id=GestiLab_gestilab).

Para repetirla, desde la raíz:

```bash
mvn -f inventario-service/pom.xml clean verify   # inventario-service/target/site/jacoco/
mvn -f prestamos-service/pom.xml clean verify    # prestamos-service/target/site/jacoco/
cd cliente && npm ci && npm test -- --watch=false --coverage   # cliente/coverage/
```
