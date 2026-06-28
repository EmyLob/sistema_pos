using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;

namespace POS.API.Models
{
    [Table("impuestos")]
    public class Impuesto
    {
        [Key]
        [Column("id")]
        public int Id { get; set; }

        [Required]
        [StringLength(100)]
        [Column("nombre")]
        public string Nombre { get; set; } = string.Empty;

        [Required]
        [Column("porcentaje", TypeName = "decimal(5,2)")]
        public decimal Porcentaje { get; set; }

        [StringLength(255)]
        [Column("descripcion")]
        public string? Descripcion { get; set; }

        [Required]
        [Column("activo")]
        public bool Activo { get; set; } = true;

        [Required]
        [Column("creado_en")]
        public DateTime CreadoEn { get; set; } = DateTime.Now;
    }

    [Table("categorias")]
    public class Categoria
    {
        [Key]
        [Column("id")]
        public int Id { get; set; }

        [Required]
        [StringLength(100)]
        [Column("nombre")]
        public string Nombre { get; set; } = string.Empty;

        [StringLength(255)]
        [Column("descripcion")]
        public string? Descripcion { get; set; }

        [Required]
        [Column("impuesto_id")]
        public int ImpuestoId { get; set; }

        [Required]
        [Column("activo")]
        public bool Activo { get; set; } = true;

        [Required]
        [Column("creado_en")]
        public DateTime CreadoEn { get; set; } = DateTime.Now;

        // Navigation
        [ForeignKey("ImpuestoId")]
        [JsonIgnore]
        public virtual Impuesto? Impuesto { get; set; }
    }

    [Table("proveedores")]
    public class Proveedor
    {
        [Key]
        [Column("id")]
        public int Id { get; set; }

        [Required]
        [StringLength(150)]
        [Column("nombre")]
        public string Nombre { get; set; } = string.Empty;

        [StringLength(100)]
        [Column("contacto")]
        public string? Contacto { get; set; }

        [StringLength(20)]
        [Column("telefono")]
        public string? Telefono { get; set; }

        [StringLength(100)]
        [Column("email")]
        public string? Email { get; set; }

        [StringLength(255)]
        [Column("direccion")]
        public string? Direccion { get; set; }

        [Required]
        [Column("activo")]
        public bool Activo { get; set; } = true;

        [Required]
        [Column("creado_en")]
        public DateTime CreadoEn { get; set; } = DateTime.Now;
    }

    [Table("clientes")]
    public class Cliente
    {
        [Key]
        [Column("id")]
        public int Id { get; set; }

        [Required]
        [StringLength(5)]
        [Column("tipo_doc")]
        public string TipoDoc { get; set; } = "CC";

        [StringLength(20)]
        [Column("numero_doc")]
        public string? NumeroDoc { get; set; }

        [Required]
        [StringLength(200)]
        [Column("nombre")]
        public string Nombre { get; set; } = string.Empty;

        [StringLength(20)]
        [Column("telefono")]
        public string? Telefono { get; set; }

        [StringLength(100)]
        [Column("email")]
        public string? Email { get; set; }

        [StringLength(255)]
        [Column("direccion")]
        public string? Direccion { get; set; }

        [Required]
        [Column("activo")]
        public bool Activo { get; set; } = true;

        [Required]
        [Column("creado_en")]
        public DateTime CreadoEn { get; set; } = DateTime.Now;
    }

    [Table("usuarios")]
    public class Usuario
    {
        [Key]
        [Column("id")]
        public int Id { get; set; }

        [Required]
        [StringLength(150)]
        [Column("nombre")]
        public string Nombre { get; set; } = string.Empty;

        [Required]
        [StringLength(100)]
        [Column("email")]
        public string Email { get; set; } = string.Empty;

        [Required]
        [StringLength(255)]
        [Column("password_hash")]
        public string PasswordHash { get; set; } = string.Empty;

        [Required]
        [StringLength(20)]
        [Column("rol")]
        public string Rol { get; set; } = "cajero"; // admin, cajero, supervisor

        [Required]
        [Column("activo")]
        public bool Activo { get; set; } = true;

        [Required]
        [Column("creado_en")]
        public DateTime CreadoEn { get; set; } = DateTime.Now;
    }

    [Table("productos")]
    public class Producto
    {
        [Key]
        [Column("id")]
        public int Id { get; set; }

        [StringLength(50)]
        [Column("codigo_barras")]
        public string? CodigoBarras { get; set; }

        [Required]
        [StringLength(200)]
        [Column("nombre")]
        public string Nombre { get; set; } = string.Empty;

        [Column("descripcion")]
        public string? Descripcion { get; set; }

        [Column("categoria_id")]
        public int? CategoriaId { get; set; }

        [Column("proveedor_id")]
        public int? ProveedorId { get; set; }

        [Required]
        [Column("impuesto_id")]
        public int ImpuestoId { get; set; } = 1;

        [Required]
        [Column("precio_compra", TypeName = "decimal(10,2)")]
        public decimal PrecioCompra { get; set; }

        [Required]
        [Column("precio_venta", TypeName = "decimal(10,2)")]
        public decimal PrecioVenta { get; set; }

        [Required]
        [Column("stock_actual", TypeName = "decimal(10,3)")]
        public decimal StockActual { get; set; }

        [Required]
        [Column("stock_minimo", TypeName = "decimal(10,3)")]
        public decimal StockMinimo { get; set; } = 5.000m;

        [Required]
        [StringLength(20)]
        [Column("unidad_medida")]
        public string UnidadMedida { get; set; } = "unidad"; // unidad, kg, g, litro, ml, metro, caja

        [Required]
        [Column("venta_por_peso")]
        public bool VentaPorPeso { get; set; } = false;

        [StringLength(500)]
        [Column("imagen_url")]
        public string? ImagenUrl { get; set; }

        [Required]
        [Column("activo")]
        public bool Activo { get; set; } = true;

        [Required]
        [Column("creado_en")]
        public DateTime CreadoEn { get; set; } = DateTime.Now;

        [Required]
        [Column("actualizado_en")]
        public DateTime ActualizadoEn { get; set; } = DateTime.Now;

        // Navigations
        [ForeignKey("CategoriaId")]
        public virtual Categoria? Categoria { get; set; }

        [ForeignKey("ProveedorId")]
        public virtual Proveedor? Proveedor { get; set; }

        [ForeignKey("ImpuestoId")]
        public virtual Impuesto? Impuesto { get; set; }
    }

    [Table("historico_precios")]
    public class HistoricoPrecio
    {
        [Key]
        [Column("id")]
        public int Id { get; set; }

        [Required]
        [Column("producto_id")]
        public int ProductoId { get; set; }

        [Required]
        [Column("precio_compra", TypeName = "decimal(10,2)")]
        public decimal PrecioCompra { get; set; }

        [Required]
        [Column("precio_venta", TypeName = "decimal(10,2)")]
        public decimal PrecioVenta { get; set; }

        [StringLength(255)]
        [Column("motivo")]
        public string? Motivo { get; set; }

        [Column("usuario_id")]
        public int? UsuarioId { get; set; }

        [Required]
        [Column("vigente_desde")]
        public DateTime VigenteDesde { get; set; } = DateTime.Now;

        [ForeignKey("ProductoId")]
        [JsonIgnore]
        public virtual Producto? Producto { get; set; }

        [ForeignKey("UsuarioId")]
        [JsonIgnore]
        public virtual Usuario? Usuario { get; set; }
    }

    [Table("turnos")]
    public class Turno
    {
        [Key]
        [Column("id")]
        public int Id { get; set; }

        [Required]
        [Column("usuario_id")]
        public int UsuarioId { get; set; }

        [Required]
        [Column("apertura")]
        public DateTime Apertura { get; set; } = DateTime.Now;

        [Column("cierre")]
        public DateTime? Cierre { get; set; }

        [Required]
        [Column("monto_inicial", TypeName = "decimal(10,2)")]
        public decimal MontoInicial { get; set; }

        [Column("monto_cierre", TypeName = "decimal(10,2)")]
        public decimal? MontoCierre { get; set; }

        [Required]
        [StringLength(20)]
        [Column("estado")]
        public string Estado { get; set; } = "abierto"; // abierto, cerrado

        [ForeignKey("UsuarioId")]
        public virtual Usuario? Usuario { get; set; }
    }

    [Table("facturas")]
    public class Factura
    {
        [Key]
        [Column("id")]
        public int Id { get; set; }

        [Required]
        [StringLength(20)]
        [Column("numero_factura")]
        public string NumeroFactura { get; set; } = string.Empty;

        [Required]
        [Column("cliente_id")]
        public int ClienteId { get; set; } = 1;

        [Required]
        [Column("usuario_id")]
        public int UsuarioId { get; set; }

        [Column("turno_id")]
        public int? TurnoId { get; set; }

        [Required]
        [Column("fecha")]
        public DateTime Fecha { get; set; } = DateTime.Now;

        [Required]
        [Column("subtotal", TypeName = "decimal(10,2)")]
        public decimal Subtotal { get; set; }

        [Required]
        [Column("total_iva", TypeName = "decimal(10,2)")]
        public decimal TotalIva { get; set; }

        [Required]
        [Column("total", TypeName = "decimal(10,2)")]
        public decimal Total { get; set; }

        [Required]
        [Column("costo_total", TypeName = "decimal(10,2)")]
        public decimal CostoTotal { get; set; }

        [Required]
        [StringLength(20)]
        [Column("metodo_pago")]
        public string MetodoPago { get; set; } = "efectivo"; // efectivo, tarjeta, transferencia, mixto

        [Column("monto_recibido", TypeName = "decimal(10,2)")]
        public decimal? MontoRecibido { get; set; }

        [Column("cambio", TypeName = "decimal(10,2)")]
        public decimal? Cambio { get; set; }

        [Required]
        [StringLength(20)]
        [Column("estado")]
        public string Estado { get; set; } = "pagada"; // pendiente, pagada, anulada

        [Column("notes")]
        public string? Notes { get; set; }

        [ForeignKey("ClienteId")]
        public virtual Cliente? Cliente { get; set; }

        [ForeignKey("UsuarioId")]
        public virtual Usuario? Usuario { get; set; }

        [ForeignKey("TurnoId")]
        [JsonIgnore]
        public virtual Turno? Turno { get; set; }

        public virtual ICollection<DetalleFactura> Detalles { get; set; } = new List<DetalleFactura>();
    }

    [Table("detalle_factura")]
    public class DetalleFactura
    {
        [Key]
        [Column("id")]
        public int Id { get; set; }

        [Required]
        [Column("factura_id")]
        public int FacturaId { get; set; }

        [Required]
        [Column("producto_id")]
        public int ProductoId { get; set; }

        [Required]
        [Column("cantidad", TypeName = "decimal(10,3)")]
        public decimal Cantidad { get; set; }

        [Required]
        [Column("precio_unitario", TypeName = "decimal(10,2)")]
        public decimal PrecioUnitario { get; set; }

        [Required]
        [Column("costo_unitario", TypeName = "decimal(10,2)")]
        public decimal CostoUnitario { get; set; }

        [Required]
        [Column("impuesto_porcentaje", TypeName = "decimal(5,2)")]
        public decimal ImpuestoPorcentaje { get; set; }

        [Required]
        [Column("iva_valor", TypeName = "decimal(10,2)")]
        public decimal IvaValor { get; set; }

        [Required]
        [Column("subtotal", TypeName = "decimal(10,2)")]
        public decimal Subtotal { get; set; }

        [Required]
        [Column("total", TypeName = "decimal(10,2)")]
        public decimal Total { get; set; }

        // Mapear columna generada en la BD (Read-Only)
        [DatabaseGenerated(DatabaseGeneratedOption.Computed)]
        [Column("ganancia_linea", TypeName = "decimal(10,2)")]
        public decimal GananciaLinea { get; private set; }

        [ForeignKey("FacturaId")]
        [JsonIgnore]
        public virtual Factura? Factura { get; set; }

        [ForeignKey("ProductoId")]
        public virtual Producto? Producto { get; set; }
    }

    [Table("movimientos_inventario")]
    public class MovimientoInventario
    {
        [Key]
        [Column("id")]
        public int Id { get; set; }

        [Required]
        [Column("producto_id")]
        public int ProductoId { get; set; }

        [Required]
        [StringLength(10)]
        [Column("tipo")]
        public string Tipo { get; set; } = "entrada"; // entrada, salida, ajuste

        [Required]
        [Column("cantidad", TypeName = "decimal(10,3)")]
        public decimal Cantidad { get; set; }

        [Required]
        [Column("stock_anterior", TypeName = "decimal(10,3)")]
        public decimal StockAnterior { get; set; }

        [Required]
        [Column("stock_nuevo", TypeName = "decimal(10,3)")]
        public decimal StockNuevo { get; set; }

        [Column("costo_unitario", TypeName = "decimal(10,2)")]
        public decimal? CostoUnitario { get; set; }

        [Column("referencia_id")]
        public int? ReferenciaId { get; set; }

        [StringLength(50)]
        [Column("referencia_tipo")]
        public string? ReferenciaTipo { get; set; }

        [Column("usuario_id")]
        public int? UsuarioId { get; set; }

        [Column("notas")]
        public string? Notas { get; set; }

        [Required]
        [Column("creado_en")]
        public DateTime CreadoEn { get; set; } = DateTime.Now;

        [ForeignKey("ProductoId")]
        public virtual Producto? Producto { get; set; }

        [ForeignKey("UsuarioId")]
        public virtual Usuario? Usuario { get; set; }
    }

    // Modelos para Vistas Estadísticas
    public class StatsDiarias
    {
        public DateTime Dia { get; set; }
        public int NumVentas { get; set; }
        public decimal TotalIngresos { get; set; }
        public decimal TotalCostos { get; set; }
        public decimal TotalGanancia { get; set; }
        public decimal TotalIva { get; set; }
        public decimal TicketPromedio { get; set; }
        public decimal MargenPct { get; set; }
    }

    public class StatsMensuales
    {
        public int Anio { get; set; }
        public int Mes { get; set; }
        public string NombreMes { get; set; } = string.Empty;
        public int NumVentas { get; set; }
        public decimal TotalIngresos { get; set; }
        public decimal TotalCostos { get; set; }
        public decimal TotalGanancia { get; set; }
        public decimal TotalIva { get; set; }
        public decimal TicketPromedio { get; set; }
        public decimal MargenPct { get; set; }
    }

    public class TopProductoMes
    {
        public int Id { get; set; }
        public string? CodigoBarras { get; set; }
        public string Nombre { get; set; } = string.Empty;
        public string Categoria { get; set; } = string.Empty;
        public decimal UnidadesVendidas { get; set; }
        public decimal IngresosSinIva { get; set; }
        public decimal IngresosConIva { get; set; }
        public decimal GananciaTotal { get; set; }
    }

    public class StockBajo
    {
        public int Id { get; set; }
        public string? CodigoBarras { get; set; }
        public string Nombre { get; set; } = string.Empty;
        public string Categoria { get; set; } = string.Empty;
        public string UnidadMedida { get; set; } = "unidad";
        public decimal StockActual { get; set; }
        public decimal StockMinimo { get; set; }
        public decimal UnidadesFaltantes { get; set; }
    }

    public class DashboardHoy
    {
        public DateTime Fecha { get; set; }
        public int VentasHoy { get; set; }
        public decimal IngresosHoy { get; set; }
        public decimal CostosHoy { get; set; }
        public decimal GananciaHoy { get; set; }
        public decimal IvaHoy { get; set; }
        public decimal TicketPromedioHoy { get; set; }
        public decimal MargenHoyPct { get; set; }
    }
}
