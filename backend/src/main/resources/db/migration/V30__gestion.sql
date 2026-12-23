-- Gestión del negocio: inventario con recetas, compras, gastos, cupones, club
-- de puntos, turnos del personal y charlas del asistente del sitio.
--
-- Va aparte de las comandas y los pagos a propósito: nada de aquí es necesario
-- para tomar un pedido ni para cobrarlo. Las órdenes se citan por id y sin
-- llave foránea, para que la papelera de ventas las pueda seguir borrando.

create table insumos (
  id bigserial primary key,
  nombre text not null,
  categoria text not null default 'General',
  unidad text not null default 'und',
  stock numeric(14,3) not null default 0,
  minimo numeric(14,3) not null default 0,
  costo_unitario numeric(14,2) not null default 0,
  proveedor text,
  activo boolean not null default true,
  demo boolean not null default false
);

create table recetas (
  item_carta_id text not null references items_carta (id) on delete cascade,
  insumo_id bigint not null references insumos (id) on delete cascade,
  cantidad numeric(14,3) not null check (cantidad > 0),
  primary key (item_carta_id, insumo_id)
);

create table preparaciones (
  insumo_id bigint not null references insumos (id) on delete cascade,
  componente_id bigint not null references insumos (id) on delete cascade,
  cantidad numeric(14,6) not null check (cantidad > 0),
  primary key (insumo_id, componente_id)
);

create table movimientos_inventario (
  id bigserial primary key,
  insumo_id bigint not null references insumos (id) on delete cascade,
  tipo text not null check (tipo in ('entrada','venta','merma','ajuste','devolucion','produccion')),
  cantidad numeric(14,3) not null,
  stock_resultante numeric(14,3) not null,
  costo_total numeric(14,2) not null default 0,
  motivo text,
  orden_id text,
  usuario text,
  creado timestamptz not null default now()
);
create index movimientos_inventario_creado on movimientos_inventario (creado desc);
create index movimientos_inventario_orden on movimientos_inventario (orden_id);

create table proveedores (
  id bigserial primary key,
  nombre text not null unique,
  nit text,
  contacto text,
  telefono text,
  dias_credito integer not null default 0,
  activo boolean not null default true,
  demo boolean not null default false
);

create table compras (
  id bigserial primary key,
  proveedor_id bigint not null references proveedores (id) on delete cascade,
  factura text,
  fecha date not null,
  vence date,
  total bigint not null check (total >= 0),
  pagado bigint not null default 0,
  usuario text,
  creado timestamptz not null default now()
);

create table compra_items (
  id bigserial primary key,
  compra_id bigint not null references compras (id) on delete cascade,
  insumo_id bigint not null references insumos (id) on delete cascade,
  cantidad numeric(14,3) not null check (cantidad > 0),
  costo_total bigint not null default 0,
  vence date,
  resuelto boolean not null default false
);

create table conteos (
  id bigserial primary key,
  usuario text,
  diferencia bigint not null default 0,
  insumos integer not null default 0,
  distintos integer not null default 0,
  demo boolean not null default false,
  creado timestamptz not null default now()
);

create table gastos (
  id bigserial primary key,
  concepto text not null,
  categoria text not null,
  monto bigint not null check (monto > 0),
  fecha date not null,
  usuario text,
  demo boolean not null default false
);

create table cupones (
  id bigserial primary key,
  codigo text not null unique,
  tipo text not null check (tipo in ('porcentaje','valor')),
  valor bigint not null check (valor > 0),
  minimo bigint not null default 0,
  vence date,
  usos_max integer,
  usos integer not null default 0,
  descontado bigint not null default 0,
  activo boolean not null default true,
  demo boolean not null default false
);

create table puntos (
  id bigserial primary key,
  telefono text not null,
  puntos integer not null,
  motivo text not null,
  orden_id text,
  creado timestamptz not null default now()
);
create index puntos_telefono on puntos (telefono);

create table turnos_personal (
  id bigserial primary key,
  usuario_id text not null references usuarios (id) on delete cascade,
  entrada timestamptz not null default now(),
  salida timestamptz,
  demo boolean not null default false
);
create unique index turnos_personal_abierto on turnos_personal (usuario_id) where salida is null;

create table bitacora (
  id bigserial primary key,
  accion text not null,
  detalle text,
  usuario text,
  demo boolean not null default false,
  creado timestamptz not null default now()
);

create table charlas (
  id text primary key,
  inicio timestamptz not null default now(),
  actualizado timestamptz not null default now(),
  resultado text not null default 'abierta',
  nombre text,
  mensajes jsonb not null default '[]'::jsonb,
  demo boolean not null default false
);

-- Las ventas que ya movieron inventario y puntos. Lo cobrado antes de estrenar
-- el módulo queda anotado de una vez: si no, el primer arranque descontaría de
-- la bodega todo el historial.
create table gestion_ordenes (orden_id text primary key, creado timestamptz not null default now());
insert into gestion_ordenes (orden_id) select id from ordenes where estado = 'pagada';

create table gestion_ajustes (clave text primary key, valor jsonb not null);
insert into gestion_ajustes (clave, valor) values
  ('club', '{"activo":false,"pesosPorPunto":1000,"premios":[{"nombre":"Limonada de coco","puntos":150},{"nombre":"Papas a la francesa","puntos":200},{"nombre":"Hamburguesa Carly’s","puntos":400}]}');
