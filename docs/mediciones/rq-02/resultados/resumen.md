# Resultados RQ-02 Testabilidad

Commit medido: `94ba133` (archivos sin commitear: 1) · 2026-12-06 18:11

| Medición | Resultado | Umbral |
|---|---|---|
| Cobertura de instrucciones del dominio, inventario-service | 100.0 % | ≥ 70 % |
| Cobertura de instrucciones del dominio, prestamos-service | 94.9 % | ≥ 70 % |
| Tiempo del conjunto completo, inventario-service | 36 s | < 60 s |
| Tiempo del conjunto completo, prestamos-service | 46 s | < 60 s |
| Llamadas al reloj del sistema en el dominio | 0 | 0 |
| Pruebas con la fecha adelantada un año | idéntico respecto a la fecha normal | idéntico |
| Pruebas que no se comparan con la fecha adelantada (necesitan Docker, no hay dentro del contenedor) | inventario-service: 3 · prestamos-service: 17 | informativo |
| Regla del retraso invertida | detectada | al menos una prueba falla nombrando la regla |

Archivos: `cobertura.txt`, `jacoco-*.csv`, `tiempos.txt`, `reloj-sistema.txt`, `faketime.txt`, `regla-invertida.txt`, `entorno.txt`.
