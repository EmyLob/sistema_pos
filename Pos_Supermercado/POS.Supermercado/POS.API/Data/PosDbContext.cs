using Microsoft.EntityFrameworkCore;
using POS.API.Models;

namespace POS.API.Data
{
    public class PosDbContext : DbContext
    {
        public PosDbContext(DbContextOptions<PosDbContext> options) : base(options)
        {
        }

        public DbSet<Impuesto> Impuestos { get; set; }
        public DbSet<Categoria> Categorias { get; set; }
        public DbSet<Proveedor> Proveedores { get; set; }
        public DbSet<Cliente> Clientes { get; set; }
        public DbSet<Usuario> Usuarios { get; set; }
        public DbSet<Producto> Productos { get; set; }
        public DbSet<HistoricoPrecio> HistoricosPrecios { get; set; }
        public DbSet<Turno> Turnos { get; set; }
        public DbSet<Factura> Facturas { get; set; }
        public DbSet<DetalleFactura> DetallesFacturas { get; set; }
        public DbSet<MovimientoInventario> MovimientosInventario { get; set; }

        // Views Keyless DbSets
        public DbSet<StatsDiarias> StatsDiarias { get; set; }
        public DbSet<StatsMensuales> StatsMensuales { get; set; }
        public DbSet<TopProductoMes> TopProductosMes { get; set; }
        public DbSet<StockBajo> StocksBajo { get; set; }
        public DbSet<DashboardHoy> DashboardsHoy { get; set; }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            // Mapeo de Vistas Estadísticas como Entidades Keyless
            modelBuilder.Entity<StatsDiarias>(eb =>
            {
                eb.HasNoKey();
                eb.ToView("v_stats_diario");
                eb.Property(p => p.Dia).HasColumnName("dia");
                eb.Property(p => p.NumVentas).HasColumnName("num_ventas");
                eb.Property(p => p.TotalIngresos).HasColumnName("total_ingresos");
                eb.Property(p => p.TotalCostos).HasColumnName("total_costos");
                eb.Property(p => p.TotalGanancia).HasColumnName("total_ganancia");
                eb.Property(p => p.TotalIva).HasColumnName("total_iva");
                eb.Property(p => p.TicketPromedio).HasColumnName("ticket_promedio");
                eb.Property(p => p.MargenPct).HasColumnName("margen_pct");
            });

            modelBuilder.Entity<StatsMensuales>(eb =>
            {
                eb.HasNoKey();
                eb.ToView("v_stats_mensual");
                eb.Property(p => p.Anio).HasColumnName("anio");
                eb.Property(p => p.Mes).HasColumnName("mes");
                eb.Property(p => p.NombreMes).HasColumnName("nombre_mes");
                eb.Property(p => p.NumVentas).HasColumnName("num_ventas");
                eb.Property(p => p.TotalIngresos).HasColumnName("total_ingresos");
                eb.Property(p => p.TotalCostos).HasColumnName("total_costos");
                eb.Property(p => p.TotalGanancia).HasColumnName("total_ganancia");
                eb.Property(p => p.TotalIva).HasColumnName("total_iva");
                eb.Property(p => p.TicketPromedio).HasColumnName("ticket_promedio");
                eb.Property(p => p.MargenPct).HasColumnName("margen_pct");
            });

            modelBuilder.Entity<TopProductoMes>(eb =>
            {
                eb.HasNoKey();
                eb.ToView("v_top_productos_mes");
                eb.Property(p => p.Id).HasColumnName("id");
                eb.Property(p => p.CodigoBarras).HasColumnName("codigo_barras");
                eb.Property(p => p.Nombre).HasColumnName("nombre");
                eb.Property(p => p.Categoria).HasColumnName("categoria");
                eb.Property(p => p.UnidadesVendidas).HasColumnName("unidades_vendidas");
                eb.Property(p => p.IngresosSinIva).HasColumnName("ingresos_sin_iva");
                eb.Property(p => p.IngresosConIva).HasColumnName("ingresos_con_iva");
                eb.Property(p => p.GananciaTotal).HasColumnName("ganancia_total");
            });

            modelBuilder.Entity<StockBajo>(eb =>
            {
                eb.HasNoKey();
                eb.ToView("v_stock_bajo");
                eb.Property(p => p.Id).HasColumnName("id");
                eb.Property(p => p.CodigoBarras).HasColumnName("codigo_barras");
                eb.Property(p => p.Nombre).HasColumnName("nombre");
                eb.Property(p => p.Categoria).HasColumnName("categoria");
                eb.Property(p => p.UnidadMedida).HasColumnName("unidad_medida");
                eb.Property(p => p.StockActual).HasColumnName("stock_actual");
                eb.Property(p => p.StockMinimo).HasColumnName("stock_minimo");
                eb.Property(p => p.UnidadesFaltantes).HasColumnName("unidades_faltantes");
            });

            modelBuilder.Entity<DashboardHoy>(eb =>
            {
                eb.HasNoKey();
                eb.ToView("v_dashboard_hoy");
                eb.Property(p => p.Fecha).HasColumnName("fecha");
                eb.Property(p => p.VentasHoy).HasColumnName("ventas_hoy");
                eb.Property(p => p.IngresosHoy).HasColumnName("ingresos_hoy");
                eb.Property(p => p.CostosHoy).HasColumnName("costos_hoy");
                eb.Property(p => p.GananciaHoy).HasColumnName("ganancia_hoy");
                eb.Property(p => p.IvaHoy).HasColumnName("iva_hoy");
                eb.Property(p => p.TicketPromedioHoy).HasColumnName("ticket_promedio_hoy");
                eb.Property(p => p.MargenHoyPct).HasColumnName("margen_hoy_pct");
            });
        }
    }
}
