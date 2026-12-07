# Cobertura de pruebas · GestiLab

Historia SCRUM-33. Cifras del artefacto `informes-cobertura` de la [ejecución 47738813057 del CI](https://github.com/GestiLab/gestilab/actions/runs/47738813057)
sobre `main` (`dc4104a`, 7 de diciembre de 2026 UTC), con el sistema final: RF-10, las fechas reales de entrega y devolución
y el código de la unidad en la vista del auxiliar. JaCoCo en cada servicio y V8 en `cliente`.
Todas las pruebas pasaron: 307 en `inventario-service`, 372 en `prestamos-service` (2 omitidas
por diseño) y 364 en `cliente`.

| Componente | Instrucciones / sentencias | Líneas | Ramas | Métodos / funciones |
|---|---:|---:|---:|---:|
| `inventario-service` | 2532/2596 (97,53 %) | 534/552 (96,74 %) | 198/220 (90,00 %) | 170/173 (98,27 %) |
| `prestamos-service` | 3032/3186 (95,17 %) | 716/755 (94,83 %) | 196/234 (83,76 %) | 209/214 (97,66 %) |
| `cliente` | 98,62 % | 1494/1506 (99,20 %) | 803/841 (95,48 %) | 327/333 (98,19 %) |

Cobertura de instrucciones de los paquetes `domain` (umbral de RQ-02: 70 %):
`inventario-service` 1070/1070 (100 %) y `prestamos-service` 1079/1133 (95,23 %).
Es un dato de apoyo; la medición formal de RQ-02 está en [docs/mediciones/rq-02](../mediciones/rq-02/README.md).

Los informes completos (JaCoCo XML y CSV, LCOV) los genera el CI en cada push a `main`, en el artefacto
[`informes-cobertura`](https://github.com/GestiLab/gestilab/actions/runs/47738813057/artifacts/16024929508) de la [ejecución 47738813057](https://github.com/GestiLab/gestilab/actions/runs/47738813057); GitHub lo conserva hasta el 6 de enero
de 2027, por eso este resumen queda en el repositorio. La cobertura de sentencias de `cliente` solo trae el porcentaje porque
el informe LCOV no cuenta sentencias; el porcentaje sale de la tabla de V8 en el registro del CI.
SonarCloud los usa en el [análisis de calidad](https://sonarcloud.io/dashboard?id=GestiLab_gestilab).

Para repetirla, desde la raíz:

```bash
mvn -f inventario-service/pom.xml clean verify   # inventario-service/target/site/jacoco/
mvn -f prestamos-service/pom.xml clean verify    # prestamos-service/target/site/jacoco/
cd cliente && npm ci && npm test -- --watch=false --coverage   # cliente/coverage/
```
