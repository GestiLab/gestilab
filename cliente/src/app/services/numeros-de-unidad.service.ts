import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Unidad } from '../models/unidad';

// El préstamo solo trae el id de la unidad; el número de inventario (el que la persona reconoce, por ejemplo
// POR-011) lo tiene inventario. Un solo servicio lo pide y lo recuerda para que Mis préstamos, Atender préstamos
// y Retrasos muestren el mismo nombre. Es un adorno: si inventario no responde se queda el id y no se muestra error.
@Injectable({ providedIn: 'root' })
export class NumerosDeUnidadService {

  private readonly http = inject(HttpClient);
  private readonly unidadesUrl = `${environment.apiUrl}/unidades`;

  private readonly _numeros = signal<Record<number, string | undefined>>({});   // id de unidad → número de inventario
  private readonly enCamino = new Set<number>();                                 // ids ya pedidos y sin respuesta

  readonly numeros = this._numeros.asReadonly();

  // Pide solo los que aún no conoce; un id repetido o ya en camino no genera otra petición.
  cargarPara(ids: Iterable<number>): void {
    const conocidos = this._numeros();
    for (const id of new Set(ids)) {
      if (conocidos[id] || this.enCamino.has(id)) continue;
      this.enCamino.add(id);
      this.http.get<Unidad>(`${this.unidadesUrl}/${id}`).subscribe({
        next: (unidad) => {
          this._numeros.update((numeros) => ({ ...numeros, [id]: unidad.numeroInventario }));
          this.enCamino.delete(id);
        },
        error: () => this.enCamino.delete(id),   // sin respuesta: se podrá intentar de nuevo en la próxima carga
      });
    }
  }
}
