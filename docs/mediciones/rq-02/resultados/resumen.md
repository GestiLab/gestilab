# Resultados RQ-02 Testabilidad

Commit medido: `4072c2a` (archivos sin commitear: 3) · 2026-12-06 21:35

| Medición | Resultado | Umbral |
|---|---|---|
| Cobertura de instrucciones del dominio, inventario-service | 100.0 % | ≥ 70 % |
| Cobertura de instrucciones del dominio, prestamos-service | 95.2 % | ≥ 70 % |
| Tiempo del conjunto completo, inventario-service | 24 s | < 60 s |
| Tiempo del conjunto completo, prestamos-service | 36 s | < 60 s |
| Llamadas al reloj del sistema en el dominio | 0 | 0 |
| Pruebas con la fecha adelantada un año | idéntico respecto a la fecha normal | idéntico |
| Pruebas que no se comparan con la fecha adelantada (necesitan Docker, no hay dentro del contenedor) | inventario-service: 3 · prestamos-service: 17 | informativo |
| Regla del retraso invertida | detectada | al menos una prueba falla nombrando la regla |

Archivos: `cobertura.txt`, `jacoco-*.csv`, `tiempos.txt`, `reloj-sistema.txt`, `faketime.txt`, `regla-invertida.txt`, `entorno.txt`.
