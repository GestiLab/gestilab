# Informe de cobertura de pruebas — GestiLab

**Historia:** SCRUM-33, CA-6.
**Fuente:** artefacto `informes-cobertura.zip` de GitHub Actions suministrado para la ejecución del 28 de noviembre de 2026.
**Ejecución de referencia:** [CI en main #46119241710](https://github.com/GestiLab/gestilab/actions/runs/46119241710) (`8b285e9137568a701e0b611854b74c39cb51f8ff`).
**Análisis de calidad:** [SonarCloud](https://sonarcloud.io/dashboard?id=GestiLab_gestilab).

El ZIP es legible y supera la comprobación de integridad CRC. Las rutas y contadores se extrajeron del archivo suministrado; el ZIP no contiene un manifiesto que identifique por sí solo el SHA del commit. La asociación con la ejecución indicada se basa en su procedencia comunicada, no en un identificador embebido.

## Cobertura global

Cada celda muestra elementos cubiertos / total y el porcentaje calculado a dos decimales. Los servicios Java se miden con JaCoCo y Angular con LCOV. Las instrucciones JaCoCo no equivalen a las sentencias de JavaScript; los métodos Java y las funciones Angular también son métricas distintas.

| Componente | Instrucciones | Líneas | Ramas | Métodos / funciones |
|---|---:|---:|---:|---:|
| `inventario-service` | 2172/2259 (96,15%) | 461/483 (95,45%) | 156/177 (88,14%) | 146/151 (96,69%) |
| `prestamos-service` | 2726/2890 (94,33%) | 647/691 (93,63%) | 163/200 (81,50%) | 192/197 (97,46%) |
| `cliente` | No aplica | 141/141 (100,00%) | 84/84 (100,00%) | 35/35 (100,00%) |

## Cobertura de instrucciones del dominio (RQ-02)

Se suman los contadores INSTRUCTION de los paquetes `domain` y sus subpaquetes en cada XML, sin duplicar los contadores de clases ni los totales globales.

| Servicio | Cubiertas | No cubiertas | Cobertura | Umbral | Evaluación |
|---|---:|---:|---:|---:|---|
| `inventario-service` | 866 | 0 | 100,00% | ≥ 70% | Cumple en este informe |
| `prestamos-service` | 885 | 58 | 93,85% | ≥ 70% | Cumple en este informe |

Este resultado constituye evidencia de cobertura del dominio en la ejecución de referencia; no reemplaza la medición formal RQ-02, que también debe comprobar los tiempos, el reloj, el cambio de fecha y la inversión de la regla de retrasos.

## Archivos originales de cobertura

- Inventario: [JaCoCo XML](inventario-service/jacoco.xml) y [CSV](inventario-service/jacoco.csv).
- Préstamos: [JaCoCo XML](prestamos-service/jacoco.xml) y [CSV](prestamos-service/jacoco.csv).
- Angular: [LCOV](cliente/lcov.info).
- [Artefacto completo en GitHub Actions](https://github.com/GestiLab/gestilab/actions/runs/46119241710#artifacts).

SHA-256 del ZIP original: `702d6a51f81cf888a981ed8f0f82578d50297feb96d9debf50e8932597c69e42`.

## Reproducción

Descargar el artefacto `informes-cobertura` de una ejecución de CI en `main`. En cada JaCoCo XML leer los contadores globales del elemento `report` y calcular `covered / (covered + missed) × 100`. Para LCOV sumar `LH/LF`, `BRH/BRF` y `FNH/FNF` por archivo. Para el dominio usar únicamente los contadores de los paquetes `domain` y sus subpaquetes. Los informes pueden cambiar según el commit y la ejecución.

La cobertura no equivale a una ejecución exitosa de la prueba de humo, ni acredita por sí sola todos los requisitos de calidad. No se informa aquí la cobertura de código nuevo de SonarCloud, que utiliza otro alcance.
