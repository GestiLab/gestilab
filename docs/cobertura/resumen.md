# Cobertura de pruebas · GestiLab

Historia SCRUM-33. Cifras del artefacto `informes-cobertura` de la [ejecución 47712561947 del CI](https://github.com/GestiLab/gestilab/actions/runs/47712561947)
sobre `main` (`ca61d47`, 6 de diciembre de 2026), ya con el rediseño del cliente: JaCoCo en cada servicio
y V8 en `cliente`. Todas las pruebas pasaron: 304 en `inventario-service`, 352 en `prestamos-service`
(2 omitidas por diseño) y 345 en `cliente`.

| Componente | Instrucciones / sentencias | Líneas | Ramas | Métodos / funciones |
|---|---:|---:|---:|---:|
| `inventario-service` | 2511/2575 (97,51 %) | 530/548 (96,72 %) | 188/210 (89,52 %) | 170/173 (98,27 %) |
| `prestamos-service` | 2848/3002 (94,87 %) | 678/717 (94,56 %) | 168/206 (81,55 %) | 200/205 (97,56 %) |
| `cliente` | 2213/2245 (98,57 %) | 1438/1450 (99,17 %) | 766/803 (95,39 %) | 314/320 (98,12 %) |

Cobertura de instrucciones de los paquetes `domain` (umbral de RQ-02: 70 %):
`inventario-service` 1049/1049 (100 %) y `prestamos-service` 924/978 (94,48 %).
Es un dato de apoyo; la medición formal de RQ-02 está en [docs/mediciones/rq-02](../mediciones/rq-02/README.md).

Los informes completos (JaCoCo XML y CSV, LCOV) los genera el CI en cada push a `main`, en el artefacto
[`informes-cobertura`](https://github.com/GestiLab/gestilab/actions/runs/47712561947/artifacts/16013284863) de la [ejecución 47712561947](https://github.com/GestiLab/gestilab/actions/runs/47712561947); GitHub lo conserva hasta el 5 de enero
de 2027, por eso este resumen queda en el repositorio.
SonarCloud los usa en el [análisis de calidad](https://sonarcloud.io/dashboard?id=GestiLab_gestilab).

Para repetirla, desde la raíz:

```bash
mvn -f inventario-service/pom.xml clean verify   # inventario-service/target/site/jacoco/
mvn -f prestamos-service/pom.xml clean verify    # prestamos-service/target/site/jacoco/
cd cliente && npm ci && npm test -- --watch=false --coverage   # cliente/coverage/
```
