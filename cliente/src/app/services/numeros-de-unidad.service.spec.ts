import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { NumerosDeUnidadService } from './numeros-de-unidad.service';
import { environment } from '../../environments/environment';

describe('NumerosDeUnidadService', () => {
  let servicio: NumerosDeUnidadService;
  let http: HttpTestingController;
  const urlUnidad = (id: number) => `${environment.apiUrl}/unidades/${id}`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    servicio = TestBed.inject(NumerosDeUnidadService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('pide a inventario cada unidad y guarda su número de inventario', () => {
    servicio.cargarPara([12, 31]);
    http.expectOne(urlUnidad(12)).flush({ id: 12, numeroInventario: 'MUL-012' });
    http.expectOne(urlUnidad(31)).flush({ id: 31, numeroInventario: 'POR-031' });
    expect(servicio.numeros()).toEqual({ 12: 'MUL-012', 31: 'POR-031' });
  });

  it('un id repetido, o que ya viene en camino, no genera otra petición', () => {
    servicio.cargarPara([12, 12]);
    servicio.cargarPara([12]);
    http.expectOne(urlUnidad(12)).flush({ id: 12, numeroInventario: 'MUL-012' });
    expect(servicio.numeros()).toEqual({ 12: 'MUL-012' });
  });

  it('una unidad ya conocida no se vuelve a pedir', () => {
    servicio.cargarPara([12]);
    http.expectOne(urlUnidad(12)).flush({ id: 12, numeroInventario: 'MUL-012' });
    servicio.cargarPara([12]);
    expect(http.match(urlUnidad(12))).toHaveLength(0);
    expect(servicio.numeros()).toEqual({ 12: 'MUL-012' });
  });

  it('si inventario falla no se muestra error: el id queda sin número y se podrá intentar de nuevo', () => {
    servicio.cargarPara([12]);
    http.expectOne(urlUnidad(12)).flush('caído', { status: 503, statusText: 'Service Unavailable' });
    expect(servicio.numeros()[12]).toBeUndefined();

    servicio.cargarPara([12]);
    http.expectOne(urlUnidad(12)).flush({ id: 12, numeroInventario: 'MUL-012' });
    expect(servicio.numeros()[12]).toBe('MUL-012');
  });
});
