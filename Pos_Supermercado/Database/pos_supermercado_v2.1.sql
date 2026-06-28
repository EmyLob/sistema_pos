-- ============================================================
--  POS Mini Supermercado — Base de Datos v2.1
--  FIX: SET FOREIGN_KEY_CHECKS para importar sin errores
--  Orden de creación garantizado + DROP IF EXISTS incluido
-- ============================================================

SET FOREIGN_KEY_CHECKS = 0;
SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS pos_supermercado
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE pos_supermercado;

-- ============================================================
-- DROP en orden inverso (seguro para reimportar)
-- ============================================================
DROP TRIGGER  IF EXISTS trg_descontar_stock;
DROP TRIGGER  IF EXISTS trg_precio_actualizado;
DROP VIEW     IF EXISTS v_dashboard_hoy;
DROP VIEW     IF EXISTS v_stock_bajo;
DROP VIEW     IF EXISTS v_historico_precios;
DROP VIEW     IF EXISTS v_top_productos_mes;
DROP VIEW     IF EXISTS v_stats_anual;
DROP VIEW     IF EXISTS v_stats_mensual;
DROP VIEW     IF EXISTS v_stats_semanal;
DROP VIEW     IF EXISTS v_stats_diario;
DROP VIEW     IF EXISTS v_base_ventas;
DROP TABLE    IF EXISTS movimientos_inventario;
DROP TABLE    IF EXISTS detalle_factura;
DROP TABLE    IF EXISTS facturas;
DROP TABLE    IF EXISTS turnos;
DROP TABLE    IF EXISTS historico_precios;
DROP TABLE    IF EXISTS usuarios;
DROP TABLE    IF EXISTS clientes;
DROP TABLE    IF EXISTS productos;
DROP TABLE    IF EXISTS proveedores;
DROP TABLE    IF EXISTS categorias;
DROP TABLE    IF EXISTS impuestos;

-- ============================================================
-- SECCIÓN 1: TABLAR MAESTRAS (sin dependencias externas)
-- ============================================================

-- ------------------------------------------------------------
-- 1. IMPUESTOS
-- ------------------------------------------------------------
CREATE TABLE impuestos (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    nombre        VARCHAR(100)  NOT NULL,
    porcentaje    DECIMAL(5,2)  NOT NULL,
    descripcion   VARCHAR(255),
    activo        TINYINT(1)    NOT NULL DEFAULT 1,
    creado_en     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO impuestos (nombre, porcentaje, descripcion) VALUES
('Exento',       0.00, 'Productos sin IVA (canasta básica)'),
('IVA 5%',       5.00, 'Tarifa diferencial — alimentos procesados'),
('IVA 19%',     19.00, 'Tarifa general'),
('IVA Licores', 25.00, 'Licores y vinos');

-- ------------------------------------------------------------
-- 2. CATEGORÍAS  →  depende de: impuestos
-- ------------------------------------------------------------
CREATE TABLE categorias (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    nombre        VARCHAR(100)  NOT NULL,
    descripcion   VARCHAR(255),
    impuesto_id   INT           NOT NULL DEFAULT 1,
    activo        TINYINT(1)    NOT NULL DEFAULT 1,
    creado_en     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_cat_impuesto FOREIGN KEY (impuesto_id) REFERENCES impuestos(id)
);

INSERT INTO categorias (nombre, impuesto_id) VALUES
('Lácteos',           1),
('Panadería',         1),
('Carnes',            1),
('Bebidas',           3),
('Aseo',              3),
('Granos',            1),
('Snacks',            2),
('Frutas y Verduras', 1),
('Licores',           4);

-- ------------------------------------------------------------
-- 3. PROVEEDORES  (sin dependencias)
-- ------------------------------------------------------------
CREATE TABLE proveedores (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    nombre        VARCHAR(150)  NOT NULL,
    contacto      VARCHAR(100),
    telefono      VARCHAR(20),
    email         VARCHAR(100),
    direccion     VARCHAR(255),
    activo        TINYINT(1)    NOT NULL DEFAULT 1,
    creado_en     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ------------------------------------------------------------
-- 4. CLIENTES  (sin dependencias)
-- ------------------------------------------------------------
CREATE TABLE clientes (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    tipo_doc      ENUM('CC','NIT','CE','PP') NOT NULL DEFAULT 'CC',
    numero_doc    VARCHAR(20)   UNIQUE,
    nombre        VARCHAR(200)  NOT NULL,
    telefono      VARCHAR(20),
    email         VARCHAR(100),
    direccion     VARCHAR(255),
    activo        TINYINT(1)    NOT NULL DEFAULT 1,
    creado_en     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO clientes (tipo_doc, numero_doc, nombre)
VALUES ('CC', '0000000', 'CONSUMIDOR FINAL');

-- ------------------------------------------------------------
-- 5. USUARIOS  (sin dependencias)
-- ------------------------------------------------------------
CREATE TABLE usuarios (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    nombre          VARCHAR(150)  NOT NULL,
    email           VARCHAR(100)  NOT NULL UNIQUE,
    password_hash   VARCHAR(255)  NOT NULL,
    rol             ENUM('admin','cajero','supervisor') NOT NULL DEFAULT 'cajero',
    activo          TINYINT(1)    NOT NULL DEFAULT 1,
    creado_en       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Contraseña de ejemplo: Admin123* — reemplazar en producción con hash bcrypt real
-- Hashearemos con bcrypt: Admin123*
-- Hash bcrypt para 'Admin123*' de ejemplo: $2a$12$Z0H/PZq1Qj7/G0GbeRSwqOr1n5X25kF8lqO/Gz4B1Q7eM.s.E2h4q
INSERT INTO usuarios (nombre, email, password_hash, rol)
VALUES ('Administrador', 'admin@pos.local', '$2a$12$Z0H/PZq1Qj7/G0GbeRSwqOr1n5X25kF8lqO/Gz4B1Q7eM.s.E2h4q', 'admin');

-- ============================================================
-- SECCIÓN 2: TABLAS CON DEPENDENCIAS
-- ============================================================

-- ------------------------------------------------------------
-- 6. PRODUCTOS  →  depende de: categorias, proveedores, impuestos
-- ------------------------------------------------------------
CREATE TABLE productos (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    codigo_barras   VARCHAR(50)    UNIQUE,
    nombre          VARCHAR(200)   NOT NULL,
    descripcion     TEXT,
    categoria_id    INT,
    proveedor_id    INT,
    impuesto_id     INT            NOT NULL DEFAULT 1,
    precio_compra   DECIMAL(10,2)  NOT NULL DEFAULT 0.00,
    precio_venta    DECIMAL(10,2)  NOT NULL,
    stock_actual    DECIMAL(10,3)  NOT NULL DEFAULT 0.000,
    stock_minimo    DECIMAL(10,3)  NOT NULL DEFAULT 5.000,
    unidad_medida   ENUM('unidad','kg','g','litro','ml','metro','caja') NOT NULL DEFAULT 'unidad',
    venta_por_peso  TINYINT(1)     NOT NULL DEFAULT 0,
    imagen_url      VARCHAR(500),
    activo          TINYINT(1)     NOT NULL DEFAULT 1,
    creado_en       DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en  DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_prod_categoria FOREIGN KEY (categoria_id) REFERENCES categorias(id) ON DELETE SET NULL,
    CONSTRAINT fk_prod_proveedor FOREIGN KEY (proveedor_id) REFERENCES proveedores(id) ON DELETE SET NULL,
    CONSTRAINT fk_prod_impuesto  FOREIGN KEY (impuesto_id)  REFERENCES impuestos(id)
);

CREATE INDEX idx_codigo_barras ON productos(codigo_barras);
CREATE INDEX idx_nombre        ON productos(nombre);

-- ------------------------------------------------------------
-- 7. HISTÓRICO DE PRECIOS  →  depende de: productos, usuarios
-- ------------------------------------------------------------
CREATE TABLE historico_precios (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    producto_id     INT           NOT NULL,
    precio_compra   DECIMAL(10,2) NOT NULL,
    precio_venta    DECIMAL(10,2) NOT NULL,
    motivo          VARCHAR(255),
    usuario_id      INT,
    vigente_desde   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_hp_producto FOREIGN KEY (producto_id) REFERENCES productos(id),
    CONSTRAINT fk_hp_usuario  FOREIGN KEY (usuario_id)  REFERENCES usuarios(id)
);

-- ------------------------------------------------------------
-- 8. TURNOS  →  depende de: usuarios
-- ------------------------------------------------------------
CREATE TABLE turnos (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    usuario_id      INT           NOT NULL,
    apertura        DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    cierre          DATETIME,
    monto_inicial   DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    monto_cierre    DECIMAL(10,2),
    estado          ENUM('abierto','cerrado') NOT NULL DEFAULT 'abierto',

    CONSTRAINT fk_turno_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
);

-- ------------------------------------------------------------
-- 9. FACTURAS  →  depende de: clientes, usuarios, turnos
-- ------------------------------------------------------------
CREATE TABLE facturas (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    numero_factura  VARCHAR(20)   NOT NULL UNIQUE,
    cliente_id      INT           NOT NULL DEFAULT 1,
    usuario_id      INT           NOT NULL,
    turno_id        INT,
    fecha           DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    subtotal        DECIMAL(10,2) NOT NULL,
    total_iva       DECIMAL(10,2) NOT NULL,
    total           DECIMAL(10,2) NOT NULL,
    costo_total     DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    metodo_pago     ENUM('efectivo','tarjeta','transferencia','mixto') NOT NULL DEFAULT 'efectivo',
    monto_recibido  DECIMAL(10,2),
    cambio          DECIMAL(10,2),
    estado          ENUM('pendiente','pagada','anulada') NOT NULL DEFAULT 'pagada',
    notes           TEXT,

    CONSTRAINT fk_fac_cliente FOREIGN KEY (cliente_id)  REFERENCES clientes(id),
    CONSTRAINT fk_fac_usuario FOREIGN KEY (usuario_id)  REFERENCES usuarios(id),
    CONSTRAINT fk_fac_turno   FOREIGN KEY (turno_id)    REFERENCES turnos(id)
);

CREATE INDEX idx_factura_fecha  ON facturas(fecha);
CREATE INDEX idx_factura_estado ON facturas(estado);

-- ------------------------------------------------------------
-- 10. DETALLE FACTURA  →  depende de: facturas, productos
-- ------------------------------------------------------------
CREATE TABLE detalle_factura (
    id                  INT AUTO_INCREMENT PRIMARY KEY,
    factura_id          INT            NOT NULL,
    producto_id         INT            NOT NULL,
    cantidad            DECIMAL(10,3)  NOT NULL,
    precio_unitario     DECIMAL(10,2)  NOT NULL,
    costo_unitario      DECIMAL(10,2)  NOT NULL,
    impuesto_porcentaje DECIMAL(5,2)   NOT NULL,
    iva_valor           DECIMAL(10,2)  NOT NULL,
    subtotal            DECIMAL(10,2)  NOT NULL,
    total               DECIMAL(10,2)  NOT NULL,
    ganancia_linea      DECIMAL(10,2)  GENERATED ALWAYS AS
                        ((precio_unitario - costo_unitario) * cantidad) STORED,

    CONSTRAINT fk_det_factura  FOREIGN KEY (factura_id)  REFERENCES facturas(id),
    CONSTRAINT fk_det_producto FOREIGN KEY (producto_id) REFERENCES productos(id)
);

-- ------------------------------------------------------------
-- 11. MOVIMIENTOS DE INVENTARIO  →  depende de: productos, usuarios
-- ------------------------------------------------------------
CREATE TABLE movimientos_inventario (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    producto_id     INT           NOT NULL,
    tipo            ENUM('entrada','salida','ajuste') NOT NULL,
    cantidad        DECIMAL(10,3) NOT NULL,
    stock_anterior  DECIMAL(10,3) NOT NULL,
    stock_nuevo     DECIMAL(10,3) NOT NULL,
    costo_unitario  DECIMAL(10,2),
    referencia_id   INT,
    referencia_tipo VARCHAR(50),
    usuario_id      INT,
    notas           TEXT,
    creado_en       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_mov_producto FOREIGN KEY (producto_id) REFERENCES productos(id),
    CONSTRAINT fk_mov_usuario  FOREIGN KEY (usuario_id)  REFERENCES usuarios(id)
);

-- ============================================================
-- SECCIÓN 3: TRIGGERS
-- ============================================================

DELIMITER $$

-- Registra cambios de precio automáticamente
CREATE TRIGGER trg_precio_actualizado
AFTER UPDATE ON productos
FOR EACH ROW
BEGIN
    IF OLD.precio_compra <> NEW.precio_compra
    OR OLD.precio_venta  <> NEW.precio_venta THEN
        INSERT INTO historico_precios
            (producto_id, precio_compra, precio_venta, motivo)
        VALUES
            (NEW.id, NEW.precio_compra, NEW.precio_venta, 'Actualización automática');
    END IF;
END$$

-- Descuenta stock y registra movimiento al vender
CREATE TRIGGER trg_descontar_stock
AFTER INSERT ON detalle_factura
FOR EACH ROW
BEGIN
    DECLARE stock_ant DECIMAL(10,3);
    SELECT stock_actual INTO stock_ant FROM productos WHERE id = NEW.producto_id;

    UPDATE productos
    SET stock_actual = stock_actual - NEW.cantidad
    WHERE id = NEW.producto_id;

    INSERT INTO movimientos_inventario
        (producto_id, tipo, cantidad, stock_anterior, stock_nuevo,
         costo_unitario, referencia_id, referencia_tipo)
    VALUES
        (NEW.producto_id, 'salida', NEW.cantidad,
         stock_ant, stock_ant - NEW.cantidad,
         NEW.costo_unitario, NEW.factura_id, 'factura');
END$$

DELIMITER ;

-- ============================================================
-- SECCIÓN 4: VISTAS DE ESTADÍSTICAS
-- ============================================================

CREATE VIEW v_base_ventas AS
SELECT
    f.id            AS factura_id,
    f.fecha,
    f.total         AS ingresos,
    f.costo_total   AS costos,
    (f.total - f.costo_total) AS ganancia,
    f.total_iva     AS iva_cobrado,
    f.metodo_pago,
    u.nombre        AS cajero,
    f.usuario_id
FROM facturas f
JOIN usuarios u ON u.id = f.usuario_id
WHERE f.estado = 'pagada';

-- Diario
CREATE VIEW v_stats_diario AS
SELECT
    DATE(fecha)                                                          AS dia,
    COUNT(*)                                                             AS num_ventas,
    SUM(ingresos)                                                        AS total_ingresos,
    SUM(costos)                                                          AS total_costos,
    SUM(ganancia)                                                        AS total_ganancia,
    SUM(iva_cobrado)                                                     AS total_iva,
    AVG(ingresos)                                                        AS ticket_promedio,
    ROUND(SUM(ganancia) / NULLIF(SUM(ingresos),0) * 100, 2)             AS margen_pct
FROM v_base_ventas
GROUP BY DATE(fecha)
ORDER BY dia DESC;

-- Semanal
CREATE VIEW v_stats_semanal AS
SELECT
    YEAR(fecha)                                                          AS anio,
    WEEK(fecha, 1)                                                       AS semana,
    MIN(DATE(fecha))                                                     AS inicio_semana,
    MAX(DATE(fecha))                                                     AS fin_semana,
    COUNT(*)                                                             AS num_ventas,
    SUM(ingresos)                                                        AS total_ingresos,
    SUM(costos)                                                          AS total_costos,
    SUM(ganancia)                                                        AS total_ganancia,
    SUM(iva_cobrado)                                                     AS total_iva,
    AVG(ingresos)                                                        AS ticket_promedio,
    ROUND(SUM(ganancia) / NULLIF(SUM(ingresos),0) * 100, 2)             AS margen_pct
FROM v_base_ventas
GROUP BY YEAR(fecha), WEEK(fecha, 1)
ORDER BY anio DESC, semana DESC;

-- Mensual
CREATE VIEW v_stats_mensual AS
SELECT
    YEAR(fecha)                                                          AS anio,
    MONTH(fecha)                                                         AS mes,
    MONTHNAME(fecha)                                                     AS nombre_mes,
    COUNT(*)                                                             AS num_ventas,
    SUM(ingresos)                                                        AS total_ingresos,
    SUM(costos)                                                          AS total_costos,
    SUM(ganancia)                                                        AS total_ganancia,
    SUM(iva_cobrado)                                                     AS total_iva,
    AVG(ingresos)                                                        AS ticket_promedio,
    ROUND(SUM(ganancia) / NULLIF(SUM(ingresos),0) * 100, 2)             AS margen_pct
FROM v_base_ventas
GROUP BY YEAR(fecha), MONTH(fecha)
ORDER BY anio DESC, mes DESC;

-- Anual
CREATE VIEW v_stats_anual AS
SELECT
    YEAR(fecha)                                                          AS anio,
    COUNT(*)                                                             AS num_ventas,
    SUM(ingresos)                                                        AS total_ingresos,
    SUM(costos)                                                          AS total_costos,
    SUM(ganancia)                                                        AS total_ganancia,
    SUM(iva_cobrado)                                                     AS total_iva,
    AVG(ingresos)                                                        AS ticket_promedio,
    ROUND(SUM(ganancia) / NULLIF(SUM(ingresos),0) * 100, 2)             AS margen_pct
FROM v_base_ventas
GROUP BY YEAR(fecha)
ORDER BY anio DESC;

-- Top 10 productos del mes
CREATE VIEW v_top_productos_mes AS
SELECT
    p.id,
    p.codigo_barras,
    p.nombre,
    c.nombre              AS categoria,
    SUM(d.cantidad)       AS unidades_vendidas,
    SUM(d.subtotal)       AS ingresos_sin_iva,
    SUM(d.total)          AS ingresos_con_iva,
    SUM(d.ganancia_linea) AS ganancia_total
FROM detalle_factura d
JOIN productos  p ON p.id = d.producto_id
JOIN categorias c ON c.id = p.categoria_id
JOIN facturas   f ON f.id = d.factura_id
WHERE f.estado = 'pagada'
  AND YEAR(f.fecha)  = YEAR(CURDATE())
  AND MONTH(f.fecha) = MONTH(CURDATE())
GROUP BY p.id, p.nombre, c.nombre
ORDER BY ingresos_con_iva DESC
LIMIT 10;

-- Evolución de precios
CREATE VIEW v_historico_precios AS
SELECT
    hp.id,
    p.nombre              AS producto,
    p.codigo_barras,
    hp.precio_compra,
    hp.precio_venta,
    ROUND(hp.precio_venta - hp.precio_compra, 2)                           AS margen_bruto,
    ROUND((hp.precio_venta - hp.precio_compra) / hp.precio_venta * 100, 2) AS margen_pct,
    hp.motivo,
    hp.vigente_desde,
    u.nombre              AS modificado_por
FROM historico_precios hp
JOIN productos p ON p.id = hp.producto_id
LEFT JOIN usuarios u ON u.id = hp.usuario_id
ORDER BY hp.producto_id, hp.vigente_desde DESC;

-- Stock bajo
CREATE VIEW v_stock_bajo AS
SELECT
    p.id,
    p.codigo_barras,
    p.nombre,
    c.nombre              AS categoria,
    p.unidad_medida,
    p.stock_actual,
    p.stock_minimo,
    ROUND(p.stock_minimo - p.stock_actual, 3) AS unidades_faltantes
FROM productos p
LEFT JOIN categorias c ON c.id = p.categoria_id
WHERE p.stock_actual <= p.stock_minimo
  AND p.activo = 1
ORDER BY unidades_faltantes DESC;

-- Dashboard hoy
CREATE VIEW v_dashboard_hoy AS
SELECT
    CURDATE()             AS fecha,
    COUNT(*)              AS ventas_hoy,
    SUM(ingresos)         AS ingresos_hoy,
    SUM(costos)           AS costos_hoy,
    SUM(ganancia)         AS ganancia_hoy,
    SUM(iva_cobrado)      AS iva_hoy,
    AVG(ingresos)         AS ticket_promedio_hoy,
    ROUND(SUM(ganancia) / NULLIF(SUM(ingresos),0) * 100, 2) AS margen_hoy_pct
FROM v_base_ventas
WHERE DATE(fecha) = CURDATE();

-- ============================================================
-- SECCIÓN 5: DATOS DE EJEMPLO
-- ============================================================

INSERT INTO productos
    (codigo_barras, nombre, categoria_id, impuesto_id,
     precio_compra, precio_venta, stock_actual, stock_minimo, unidad_medida)
VALUES
('7702098000017',  'Leche Entera 1L',          1, 1,  2800,  3500,  50.000, 10.000, 'unidad'),
('7702098000024',  'Queso Doble Crema 500g',   1, 1,  8000, 11000,  20.000,  5.000, 'unidad'),
('7701009000012',  'Pan tajado 500g',           2, 1,  3500,  4800,  30.000,  8.000, 'unidad'),
('7750695101092',  'Coca-Cola 2L',              4, 3,  4200,  5500,  40.000, 10.000, 'unidad'),
('7702098001014',  'Jabón Lux x3',              5, 3,  5500,  7200,  25.000,  5.000, 'unidad'),
('7702009000011',  'Arroz Diana 1kg',           6, 1,  3200,  4200,  60.000, 15.000, 'unidad'),
('SIN_CODIGO_CARNE','Carne de res (a granel)', 3, 1, 14000, 19000, 100.000, 20.000, 'kg');

-- Histórico inicial de precios para cada producto
INSERT INTO historico_precios (producto_id, precio_compra, precio_venta, motivo)
SELECT id, precio_compra, precio_venta, 'Precio inicial de carga'
FROM productos;

-- ============================================================
SET FOREIGN_KEY_CHECKS = 1;
-- ============================================================
