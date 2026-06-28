// ============================================================
//  POS Mini Supermercado — Client Core Javascript v2.1
// ============================================================

const API_BASE_URL = 'http://localhost:5249/api';

// Application State
let state = {
    token: localStorage.getItem('pos_token') || null,
    user: JSON.parse(localStorage.getItem('pos_user')) || null,
    activeShift: null,
    cart: [],
    currentCustomer: { id: 1, nombre: 'CONSUMIDOR FINAL' },
    activeView: 'view-dashboard',
    
    // Cached lists for quick reference and search
    products: [],
    categories: [],
    customers: [],
    suppliers: [],
    taxes: []
};

// UI Element References
const loginScreen = document.getElementById('login-screen');
const loginForm = document.getElementById('login-form');
const navItems = document.querySelectorAll('.nav-item');
const viewportContents = document.querySelectorAll('.viewport-content');
const btnLogout = document.getElementById('btn-logout');
const profileName = document.getElementById('profile-name');
const profileRole = document.getElementById('profile-role');
const shiftStatusIndicator = document.getElementById('shift-status-indicator');
const btnShiftAction = document.getElementById('btn-shift-action');
const pageTitle = document.getElementById('page-current-title');

// Initialize Charts variables
let salesChart = null;
let paymentMethodsChart = null;

// Initialize camera reader variable
let html5QrcodeScanner = null;

// ============================================================
//  CORE UTILS & FETCH WRAPPER
// ============================================================

// Toast Notifications Helper
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    let iconClass = 'fa-circle-info';
    if (type === 'success') iconClass = 'fa-circle-check';
    if (type === 'warning') iconClass = 'fa-triangle-exclamation';
    if (type === 'error') iconClass = 'fa-circle-xmark';
    
    toast.innerHTML = `
        <i class="fa-solid ${iconClass}"></i>
        <div style="font-size: 14px; font-weight: 500;">${message}</div>
    `;
    
    container.appendChild(toast);
    
    // Auto remove
    setTimeout(() => {
        toast.style.animation = 'slideIn 0.3s reverse forwards';
        toast.addEventListener('animationend', () => toast.remove());
    }, 4000);
}

// Global modal controls
function showModal(id) {
    document.getElementById(id).classList.add('active');
}

function closeModal(id) {
    document.getElementById(id).classList.remove('active');
    // Si cerramos el modal de la cámara, apagamos la cámara
    if (id === 'modal-camera-scan' && html5QrcodeScanner) {
        html5QrcodeScanner.stop().catch(err => console.log('Camera stop error:', err));
    }
}

// Fetch helper with auth headers
async function apiFetch(endpoint, options = {}) {
    const url = `${API_BASE_URL}${endpoint}`;
    
    // Set headers
    const headers = new Headers(options.headers || {});
    if (state.token) {
        headers.set('Authorization', `Bearer ${state.token}`);
    }
    if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
    }
    
    const fetchOptions = {
        ...options,
        headers
    };
    
    try {
        const response = await fetch(url, fetchOptions);
        
        if (response.status === 401) {
            handleLogout();
            showToast('Sesión expirada. Por favor inicie sesión de nuevo.', 'error');
            throw new Error('Unauthorized');
        }
        
        if (response.status === 204) return null; // No Content
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.message || 'Error en la petición');
        }
        
        return data;
    } catch (error) {
        console.error(`API Error [${endpoint}]:`, error);
        throw error;
    }
}

// Format Currency
function formatMoney(amount) {
    return new Intl.NumberFormat('es-CO', {
        style: 'currency',
        currency: 'COP',
        minimumFractionDigits: 0
    }).format(amount);
}

// ============================================================
//  AUTHENTICATION WORKFLOW
// ============================================================

function checkAuth() {
    if (state.token && state.user) {
        loginScreen.style.display = 'none';
        profileName.textContent = state.user.nombre;
        profileRole.textContent = state.user.rol;
        
        // Cargar estado inicial
        checkActiveShift();
        loadInitialData();
        navigateTo(state.activeView);
    } else {
        loginScreen.style.display = 'flex';
    }
}

// Login Handler
loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;
    
    try {
        const data = await apiFetch('/Auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password })
        });
        
        state.token = data.token;
        state.user = data.usuario;
        
        localStorage.setItem('pos_token', data.token);
        localStorage.setItem('pos_user', JSON.stringify(data.usuario));
        
        showToast(`¡Bienvenido de nuevo, ${state.user.nombre}!`, 'success');
        checkAuth();
    } catch (error) {
        showToast(error.message || 'Error de conexión con el servidor.', 'error');
    }
});

function handleLogout() {
    state.token = null;
    state.user = null;
    state.activeShift = null;
    state.cart = [];
    localStorage.removeItem('pos_token');
    localStorage.removeItem('pos_user');
    checkAuth();
}

btnLogout.addEventListener('click', handleLogout);

// ============================================================
//  SHIFTS / TURNOS CONTROL
// ============================================================

async function checkActiveShift() {
    try {
        const shift = await apiFetch('/Turnos/activo');
        state.activeShift = shift;
        updateShiftUI(true);
    } catch (error) {
        state.activeShift = null;
        updateShiftUI(false);
    }
}

function updateShiftUI(isOpen) {
    if (isOpen) {
        shiftStatusIndicator.className = 'shift-status-pill open';
        shiftStatusIndicator.querySelector('span').textContent = 'Caja Abierta';
        btnShiftAction.innerHTML = '<i class="fa-solid fa-cash-register"></i> Cerrar Caja';
        btnShiftAction.className = 'btn btn-danger';
        // Habilitar controles POS
        document.getElementById('pos-btn-checkout').disabled = state.cart.length === 0;
    } else {
        shiftStatusIndicator.className = 'shift-status-pill closed';
        shiftStatusIndicator.querySelector('span').textContent = 'Caja Cerrada';
        btnShiftAction.innerHTML = '<i class="fa-solid fa-key"></i> Abrir Caja';
        btnShiftAction.className = 'btn btn-primary';
        // Deshabilitar controles POS
        document.getElementById('pos-btn-checkout').disabled = true;
    }
}

btnShiftAction.addEventListener('click', () => {
    if (state.activeShift) {
        // Solicitar monto de cierre
        showModal('modal-shift-close');
    } else {
        // Solicitar monto inicial
        showModal('modal-shift-open');
    }
});

// Apertura de caja submit
document.getElementById('shift-open-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const monto = parseFloat(document.getElementById('shift-open-monto').value);
    
    try {
        const shift = await apiFetch('/Turnos/apertura', {
            method: 'POST',
            body: JSON.stringify({ montoInicial: monto })
        });
        state.activeShift = shift;
        closeModal('modal-shift-open');
        updateShiftUI(true);
        showToast('¡Caja abierta correctamente!', 'success');
        loadDashboardStats();
    } catch (error) {
        showToast(error.message, 'error');
    }
});

// Cierre de caja submit
document.getElementById('shift-close-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const monto = parseFloat(document.getElementById('shift-close-monto').value);
    
    try {
        const result = await apiFetch('/Turnos/cierre', {
            method: 'POST',
            body: JSON.stringify({ montoCierre: monto })
        });
        state.activeShift = null;
        closeModal('modal-shift-close');
        updateShiftUI(false);
        
        // Limpiar form
        document.getElementById('shift-close-monto').value = '';
        
        // Reporte de Arqueo
        const t = result.turno;
        alert(`Arqueo Exitoso:
- Saldo Inicial: ${formatMoney(t.montoInicial)}
- Ventas Totales: ${formatMoney(result.totalVendido)}
- Esperado en Caja: ${formatMoney(t.montoInicial + result.totalVendido)}
- Entregado por Cajero: ${formatMoney(t.montoCierre)}
- Diferencia (Faltante/Sobrante): ${formatMoney(result.diferencia)}`);
        
        loadDashboardStats();
    } catch (error) {
        showToast(error.message, 'error');
    }
});

// ============================================================
//  NAVIGATION & DYNAMIC DATA LOAD
// ============================================================

navItems.forEach(item => {
    item.addEventListener('click', (e) => {
        e.preventDefault();
        const target = item.getAttribute('data-target');
        
        // Nav highlight
        navItems.forEach(nav => nav.classList.remove('active'));
        item.classList.add('active');
        
        navigateTo(target);
    });
});

function navigateTo(viewId) {
    state.activeView = viewId;
    
    // Viewport visibility
    viewportContents.forEach(view => {
        view.classList.remove('active');
    });
    const currentView = document.getElementById(viewId);
    if (currentView) currentView.classList.add('active');
    
    // Update Title
    const titleMap = {
        'view-dashboard': 'Estadísticas Generales',
        'view-pos': 'Terminal de Ventas (Caja POS)',
        'view-productos': 'Catálogo de Inventario',
        'view-categorias': 'Categorías de Productos',
        'view-clientes': 'Base de Datos de Clientes',
        'view-proveedores': 'Registro de Proveedores',
        'view-turnos': 'Turnos y Arqueos de Caja',
        'view-historial': 'Historial de Comprobantes'
    };
    pageTitle.textContent = titleMap[viewId] || 'Panel de Control';
    
    // Load Data relative to current view
    if (viewId === 'view-dashboard') loadDashboardStats();
    if (viewId === 'view-pos') initPOSMode();
    if (viewId === 'view-productos') loadProductsCRUD();
    if (viewId === 'view-categorias') loadCategoriesCRUD();
    if (viewId === 'view-clientes') loadClientsCRUD();
    if (viewId === 'view-proveedores') loadSuppliersCRUD();
    if (viewId === 'view-turnos') loadShiftsCRUD();
    if (viewId === 'view-historial') loadSalesHistory();
}

async function loadInitialData() {
    try {
        state.taxes = await apiFetch('/Impuestos');
        state.categories = await apiFetch('/Categorias');
        state.suppliers = await apiFetch('/Proveedores');
        state.customers = await apiFetch('/Clientes');
        state.products = await apiFetch('/Productos');
        
        // Llenar selectores dinámicos en los formularios CRUD y simulación
        populateFormDropdowns();
    } catch (e) {
        console.error('Error loading initial lookup data:', e);
    }
}

function populateFormDropdowns() {
    // Dropdown Impuestos en Productos
    const prodTax = document.getElementById('product-tax');
    prodTax.innerHTML = state.taxes.map(t => `<option value="${t.id}">${t.nombre} (${t.porcentaje}%)</option>`).join('');
    
    // Dropdown Categorias en Productos
    const prodCat = document.getElementById('product-category');
    prodCat.innerHTML = state.categories.map(c => `<option value="${c.id}">${c.nombre}</option>`).join('');
    
    // Dropdown Categorias en Formulario de Categorias (para el impuesto base de la categoria)
    const catTax = document.getElementById('category-tax');
    catTax.innerHTML = state.taxes.map(t => `<option value="${t.id}">${t.nombre} (${t.porcentaje}%)</option>`).join('');

    // Dropdown Proveedores en Productos
    const prodSup = document.getElementById('product-supplier');
    prodSup.innerHTML = '<option value="">Sin proveedor</option>' + state.suppliers.map(s => `<option value="${s.id}">${s.nombre}</option>`).join('');
    
    // Dropdown de Clientes en POS
    const posCust = document.getElementById('pos-customer-dropdown');
    posCust.innerHTML = state.customers.map(c => `<option value="${c.id}">${c.nombre} (${c.tipoDoc} ${c.numeroDoc || 'S/N'})</option>`).join('');
    
    // Dropdown Simulación de Escáner
    const simBarcode = document.getElementById('simular-barcode-select');
    simBarcode.innerHTML = state.products
        .filter(p => p.codigoBarras)
        .map(p => `<option value="${p.codigoBarras}">${p.nombre} [${p.codigoBarras}]</option>`)
        .join('');
}

// ============================================================
//  DASHBOARD & CHART.JS
// ============================================================

async function loadDashboardStats() {
    try {
        const dashboard = await apiFetch('/Stats/dashboard');
        
        // Actualizar tarjetas de reporte
        document.getElementById('stat-ventas-hoy').textContent = formatMoney(dashboard.ingresosHoy);
        document.getElementById('stat-transacciones-hoy').textContent = dashboard.ventasHoy;
        document.getElementById('stat-ganancia-hoy').textContent = formatMoney(dashboard.gananciaHoy);
        document.getElementById('stat-margen-hoy').textContent = `${dashboard.margenHoyPct}%`;
        document.getElementById('stat-capital-invertido').textContent = formatMoney(dashboard.totalInvertido);
        document.getElementById('stat-stock-bajo').textContent = dashboard.totalStockBajo;
        document.getElementById('dashboard-stock-valuation-venta').textContent = formatMoney(dashboard.valorInventarioVenta);
        
        // Cargar listas y gráficos
        const topProducts = await apiFetch('/Stats/top-productos');
        renderTopProductsTable(topProducts);
        
        const lowStock = await apiFetch('/Stats/stock-bajo');
        renderLowStockTable(lowStock);
        
        const dailySales = await apiFetch('/Stats/diario');
        renderSalesCharts(dailySales);
    } catch (e) {
        showToast('Error cargando estadísticas del Dashboard.', 'error');
    }
}

function renderTopProductsTable(products) {
    const tbody = document.querySelector('#dashboard-top-products-table tbody');
    if (!products || products.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align: center; color: var(--text-secondary);">No hay ventas registradas este mes.</td></tr>';
        return;
    }
    
    tbody.innerHTML = products.slice(0, 5).map(p => `
        <tr>
            <td><strong>${p.nombre}</strong><br><small style="color: var(--text-secondary);">${p.categoria}</small></td>
            <td>${parseFloat(p.unidadesVendidas)}</td>
            <td style="font-weight: 500;">${formatMoney(p.ingresosConIva)}</td>
            <td style="color: var(--color-success); font-weight: 600;">+${formatMoney(p.gananciaTotal)}</td>
        </tr>
    `).join('');
}

function renderLowStockTable(products) {
    const tbody = document.querySelector('#dashboard-low-stock-table tbody');
    if (!products || products.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align: center; color: var(--color-success); font-weight: 500;"><i class="fa-solid fa-circle-check"></i> El inventario se encuentra al día.</td></tr>';
        return;
    }
    
    tbody.innerHTML = products.slice(0, 5).map(p => `
        <tr>
            <td><strong>${p.nombre}</strong><br><small style="color: var(--text-secondary);">${p.categoria}</small></td>
            <td style="color: var(--color-danger); font-weight: 600;">${parseFloat(p.stockActual)} ${p.unidadMedida}</td>
            <td>${parseFloat(p.stockMinimo)}</td>
            <td style="color: var(--color-warning); font-weight: 500;">+${parseFloat(p.unidadesFaltantes)}</td>
        </tr>
    `).join('');
}

function renderSalesCharts(dailyData) {
    const ctxSales = document.getElementById('salesChart').getContext('2d');
    const ctxPayment = document.getElementById('paymentMethodsChart').getContext('2d');
    
    // Procesar datos para gráficos
    const labels = dailyData.map(d => {
        const dateObj = new Date(d.dia);
        return dateObj.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
    });
    const sales = dailyData.map(d => d.totalIngresos);
    const profits = dailyData.map(d => d.totalGanancia);
    
    // Destruir instancias previas si existen
    if (salesChart) salesChart.destroy();
    if (paymentMethodsChart) paymentMethodsChart.destroy();
    
    // 1. Gráfico de Líneas: Ventas vs Ganancia
    salesChart = new Chart(ctxSales, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Ventas Totales ($)',
                    data: sales,
                    borderColor: '#3b82f6',
                    backgroundColor: 'rgba(59, 130, 246, 0.05)',
                    borderWidth: 3,
                    fill: true,
                    tension: 0.3
                },
                {
                    label: 'Ganancias ($)',
                    data: profits,
                    borderColor: '#10b981',
                    backgroundColor: 'rgba(16, 185, 129, 0.05)',
                    borderWidth: 3,
                    fill: true,
                    tension: 0.3
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { labels: { color: '#94a3b8', font: { family: 'Outfit' } } }
            },
            scales: {
                x: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(255,255,255,0.03)' } },
                y: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(255,255,255,0.03)' } }
            }
        }
    });

    // 2. Gráfico de Métodos de Pago (Dinámico)
    // Para simplificar, agruparemos por los datos del backend o simulamos si no hay ventas
    // Pero en v_base_ventas tenemos metodo_pago, calcularemos la relación
    apiFetch('/Facturas').then(facturas => {
        const pagadas = facturas.filter(f => f.estado === 'pagada');
        const methods = { efectivo: 0, tarjeta: 0, transferencia: 0, mixto: 0 };
        pagadas.forEach(f => {
            if (methods[f.metodoPago] !== undefined) {
                methods[f.metodoPago] += f.total;
            }
        });
        
        paymentMethodsChart = new Chart(ctxPayment, {
            type: 'doughnut',
            data: {
                labels: ['Efectivo', 'Tarjeta', 'Transf.', 'Mixto'],
                datasets: [{
                    data: [methods.efectivo, methods.tarjeta, methods.transferencia, methods.mixto],
                    backgroundColor: ['#10b981', '#3b82f6', '#f59e0b', '#8b5cf6'],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: { color: '#94a3b8', font: { family: 'Outfit', size: 11 } }
                    }
                }
            }
        });
    }).catch(err => console.log('Chart payments loading error:', err));
}

// ============================================================
//  PANTALLA CAJA POS: CARRO DE COMPRAS Y ESCANEO
// ============================================================

const posSearchInput = document.getElementById('pos-search-input');
const posSuggestions = document.getElementById('pos-suggestions');
const posCartTbody = document.getElementById('pos-cart-tbody');
const posBtnCheckout = document.getElementById('pos-btn-checkout');

// Inicializar Modo POS
async function initPOSMode() {
    state.cart = [];
    state.currentCustomer = { id: 1, nombre: 'CONSUMIDOR FINAL' };
    document.getElementById('pos-current-customer-name').textContent = state.currentCustomer.nombre;
    document.getElementById('pos-notes').value = '';
    
    // Recargar productos localmente
    try {
        state.products = await apiFetch('/Productos');
        populateFormDropdowns();
    } catch (e) {}
    
    renderCart();
}

// Escuchar teclado en la caja de búsqueda (Autocomplete / Scanner físico)
let barcodeScanTimeout = null;
let barcodeBuffer = '';

// Los escáneres de código de barras actúan como teclado rápido y terminan con la tecla 'Enter'.
// Capturaremos los eventos de teclado para disparar el lector.
window.addEventListener('keypress', (e) => {
    // Solo registrar si no estamos escribiendo en campos de texto específicos, excepto en el input del POS
    if (document.activeElement.tagName === 'INPUT' && document.activeElement.id !== 'pos-search-input') {
        return; 
    }
    
    if (state.activeView !== 'view-pos') return;

    if (e.key === 'Enter') {
        if (barcodeBuffer.length >= 3) {
            handleBarcodeScanned(barcodeBuffer);
            barcodeBuffer = '';
            e.preventDefault();
        }
    } else {
        barcodeBuffer += e.key;
        clearTimeout(barcodeScanTimeout);
        barcodeScanTimeout = setTimeout(() => {
            barcodeBuffer = '';
        }, 150); // Timeout rápido: los humanos no escriben tan rápido
    }
});

// Búsqueda Manual / Autocomplete
posSearchInput.addEventListener('input', () => {
    const query = posSearchInput.value.trim().toLowerCase();
    
    if (query.length < 2) {
        posSuggestions.style.display = 'none';
        return;
    }
    
    // Filtrar localmente
    const matches = state.products.filter(p => 
        p.activo && (
            p.nombre.toLowerCase().includes(query) ||
            (p.codigoBarras && p.codigoBarras.includes(query))
        )
    );
    
    if (matches.length === 0) {
        posSuggestions.style.display = 'none';
        return;
    }
    
    posSuggestions.innerHTML = matches.slice(0, 8).map(p => `
        <div class="suggestion-item" data-id="${p.id}">
            <div>
                <div class="item-name">${p.nombre}</div>
                <div class="item-details">Cód: ${p.codigoBarras || 'S/N'} — Stock: ${parseFloat(p.stockActual)} ${p.unidadMedida}</div>
            </div>
            <div style="font-weight: 700; color: var(--accent-primary);">${formatMoney(p.precioVenta)}</div>
        </div>
    `).join('');
    
    posSuggestions.style.display = 'block';
});

// Capturar clic en elemento de la sugerencia
posSuggestions.addEventListener('click', (e) => {
    const item = e.target.closest('.suggestion-item');
    if (!item) return;
    
    const productId = parseInt(item.getAttribute('data-id'));
    const product = state.products.find(p => p.id === productId);
    
    if (product) {
        addProductToCart(product);
    }
    
    posSearchInput.value = '';
    posSuggestions.style.display = 'none';
});

// Cerrar sugerencias al hacer clic por fuera
document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-input-wrapper')) {
        posSuggestions.style.display = 'none';
    }
});

// Escuchar también cuando pulsan Enter dentro del buscador de forma directa
posSearchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        const value = posSearchInput.value.trim();
        if (value) {
            handleBarcodeScanned(value);
            posSearchInput.value = '';
            posSuggestions.style.display = 'none';
            e.preventDefault();
        }
    }
});

// Función central de búsqueda y adición por código de barras
async function handleBarcodeScanned(barcode) {
    // Buscar localmente
    let product = state.products.find(p => p.codigoBarras === barcode && p.activo);
    
    if (!product) {
        // Intentar buscar en la API
        try {
            product = await apiFetch(`/Productos/barcode/${barcode}`);
        } catch (e) {
            showToast(`Código de barras no registrado: ${barcode}`, 'warning');
            return;
        }
    }
    
    if (product) {
        addProductToCart(product);
        showToast(`Escaneado: ${product.nombre}`, 'success');
    }
}

// Botón Simular Lector
document.getElementById('pos-btn-simular-scan').addEventListener('click', () => {
    showModal('modal-simular-scan');
});

document.getElementById('simular-scan-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const barcode = document.getElementById('simular-barcode-select').value;
    closeModal('modal-simular-scan');
    handleBarcodeScanned(barcode);
});

// Botón seleccionar cliente
document.getElementById('pos-btn-select-customer').addEventListener('click', () => {
    showModal('modal-select-customer');
});

document.getElementById('pos-btn-apply-customer').addEventListener('click', () => {
    const custId = parseInt(document.getElementById('pos-customer-dropdown').value);
    const customer = state.customers.find(c => c.id === custId);
    if (customer) {
        state.currentCustomer = customer;
        document.getElementById('pos-current-customer-name').textContent = customer.nombre;
        closeModal('modal-select-customer');
        showToast(`Cliente asignado: ${customer.nombre}`, 'info');
    }
});

// Vaciar carrito
document.getElementById('pos-btn-clear').addEventListener('click', () => {
    if (confirm('¿Está seguro de vaciar la venta actual?')) {
        state.cart = [];
        renderCart();
    }
});

// AGREGAR AL CARRITO
function addProductToCart(product) {
    // Validar stock disponible
    const cartItem = state.cart.find(item => item.productoId === product.id);
    const currentQty = cartItem ? cartItem.cantidad : 0;
    
    if (product.stockActual <= currentQty) {
        showToast(`Stock insuficiente de ${product.nombre} (Disponibles: ${product.stockActual})`, 'error');
        return;
    }

    if (cartItem) {
        // Si vende por peso, incrementa en fracción o peso estándar, de lo contrario incrementa 1
        if (product.ventaPorPeso) {
            const peso = parseFloat(prompt(`Ingrese la cantidad en kg para ${product.nombre}:`, "1.00"));
            if (isNaN(peso) || peso <= 0) return;
            if (product.stockActual < (currentQty + peso)) {
                showToast(`Stock insuficiente (Disponible: ${product.stockActual} kg)`, 'error');
                return;
            }
            cartItem.cantidad += peso;
        } else {
            cartItem.cantidad += 1;
        }
    } else {
        let cantidad = 1;
        if (product.ventaPorPeso) {
            cantidad = parseFloat(prompt(`Ingrese la cantidad en kg para ${product.nombre}:`, "1.00"));
            if (isNaN(cantidad) || cantidad <= 0) return;
            if (product.stockActual < cantidad) {
                showToast(`Stock insuficiente (Disponible: ${product.stockActual} kg)`, 'error');
                return;
            }
        }
        
        state.cart.push({
            productoId: product.id,
            nombre: product.nombre,
            codigoBarras: product.codigoBarras,
            precioVenta: product.precioVenta,
            impuestoPorcentaje: product.impuesto?.porcentaje ?? 0,
            ventaPorPeso: product.ventaPorPeso,
            unidadMedida: product.unidadMedida,
            stockActual: product.stockActual,
            cantidad: cantidad
        });
    }
    
    renderCart();
}

function updateCartQuantity(productId, newQty) {
    const item = state.cart.find(i => i.productoId === productId);
    if (!item) return;
    
    if (newQty <= 0) {
        removeFromCart(productId);
        return;
    }
    
    if (item.stockActual < newQty) {
        showToast(`Stock insuficiente. Máximo disponible: ${item.stockActual}`, 'error');
        item.cantidad = item.stockActual;
    } else {
        item.cantidad = newQty;
    }
    
    renderCart();
}

function removeFromCart(productId) {
    state.cart = state.cart.filter(i => i.productoId !== productId);
    renderCart();
}

// Renderizar tabla del carrito y totales
function renderCart() {
    const tbody = document.getElementById('pos-cart-tbody');
    const cartCount = document.getElementById('pos-cart-count');
    
    if (state.cart.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="5" style="text-align: center; padding: 40px 0; color: var(--text-secondary);">
                    <i class="fa-solid fa-cart-shopping" style="font-size: 32px; display: block; margin-bottom: 12px; opacity: 0.5;"></i>
                    El carrito de compras está vacío.
                </td>
            </tr>
        `;
        cartCount.textContent = '0 ítems';
        
        // Totales en cero
        document.getElementById('pos-summary-subtotal').textContent = formatMoney(0);
        document.getElementById('pos-summary-iva').textContent = formatMoney(0);
        document.getElementById('pos-summary-total').textContent = formatMoney(0);
        posBtnCheckout.disabled = true;
        return;
    }
    
    cartCount.textContent = `${state.cart.length} ítems`;
    
    tbody.innerHTML = state.cart.map(item => {
        const totalItem = item.precioVenta * item.cantidad;
        return `
            <tr>
                <td>
                    <div class="cart-product-title">${item.nombre}</div>
                    <div class="cart-product-meta">Cód: ${item.codigoBarras || 'S/N'}</div>
                </td>
                <td>
                    <div class="quantity-control">
                        <button onclick="updateCartQuantity(${item.productoId}, ${item.cantidad - 1})">-</button>
                        <input type="number" value="${item.cantidad}" step="${item.ventaPorPeso ? '0.05' : '1'}" min="0" onchange="updateCartQuantity(${item.productoId}, parseFloat(this.value))">
                        <button onclick="updateCartQuantity(${item.productoId}, ${item.cantidad + 1})">+</button>
                    </div>
                </td>
                <td style="text-align: right;">${formatMoney(item.precioVenta)}</td>
                <td style="text-align: right; font-weight: 600;">${formatMoney(totalItem)}</td>
                <td style="text-align: center;">
                    <button class="btn-table-action delete" style="width: 24px; height: 24px;" onclick="removeFromCart(${item.productoId})" title="Quitar">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                </td>
            </tr>
        `;
    }).join('');
    
    // Calcular totales
    calculateCartTotals();
}

let cartTotals = { subtotal: 0, iva: 0, total: 0 };

function calculateCartTotals() {
    let subtotalGeneral = 0;
    let ivaGeneral = 0;
    let totalGeneral = 0;
    
    state.cart.forEach(item => {
        const totalLinea = item.precioVenta * item.cantidad;
        const pct = item.impuestoPorcentaje;
        
        // Subtotal lineal (extrayendo el IVA)
        const subtotalLinea = totalLinea / (1 + (pct / 100));
        const ivaLinea = totalLinea - subtotalLinea;
        
        subtotalGeneral += subtotalLinea;
        ivaGeneral += ivaLinea;
        totalGeneral += totalLinea;
    });
    
    cartTotals = {
        subtotal: Math.round(subtotalGeneral * 100) / 100,
        iva: Math.round(ivaGeneral * 100) / 100,
        total: Math.round(totalGeneral * 100) / 100
    };
    
    document.getElementById('pos-summary-subtotal').textContent = formatMoney(cartTotals.subtotal);
    document.getElementById('pos-summary-iva').textContent = formatMoney(cartTotals.iva);
    document.getElementById('pos-summary-total').textContent = formatMoney(cartTotals.total);
    
    // Habilitar botón checkout si hay caja abierta y productos en carrito
    posBtnCheckout.disabled = !state.activeShift;
}

// Tecla F12 para finalizar venta
window.addEventListener('keydown', (e) => {
    if (e.key === 'F12' && state.activeView === 'view-pos' && state.cart.length > 0 && state.activeShift) {
        e.preventDefault();
        openCheckout();
    }
});

// Evento Checkout Modal
posBtnCheckout.addEventListener('click', openCheckout);

function openCheckout() {
    document.getElementById('checkout-total-label').textContent = formatMoney(cartTotals.total);
    document.getElementById('checkout-recibido').value = cartTotals.total; // Default
    document.getElementById('checkout-cambio').value = formatMoney(0);
    
    // Set default payment method to 'efectivo'
    document.querySelectorAll('.payment-method-card').forEach(c => c.classList.remove('active'));
    document.querySelector('.payment-method-card[data-method="efectivo"]').classList.add('active');
    state.checkoutMethod = 'efectivo';
    
    showModal('modal-checkout');
    
    // Focus recibido
    setTimeout(() => {
        document.getElementById('checkout-recibido').focus();
        document.getElementById('checkout-recibido').select();
    }, 200);
}

// Cambio de método de pago en modal checkout
document.querySelectorAll('.payment-method-card').forEach(card => {
    card.addEventListener('click', () => {
        document.querySelectorAll('.payment-method-card').forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        state.checkoutMethod = card.getAttribute('data-method');
        
        const recibido = document.getElementById('checkout-recibido');
        if (state.checkoutMethod !== 'efectivo') {
            recibido.value = cartTotals.total;
            recibido.disabled = true;
            document.getElementById('checkout-cambio').value = formatMoney(0);
        } else {
            recibido.disabled = false;
            recibido.focus();
            recibido.select();
        }
    });
});

// Listener monto recibido
document.getElementById('checkout-recibido').addEventListener('input', (e) => {
    const recibidoVal = parseFloat(e.target.value) || 0;
    const cambio = recibidoVal - cartTotals.total;
    document.getElementById('checkout-cambio').value = formatMoney(cambio >= 0 ? cambio : 0);
});

// Enviar Pago y Facturar
document.getElementById('checkout-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const recibidoVal = parseFloat(document.getElementById('checkout-recibido').value) || 0;
    
    if (state.checkoutMethod === 'efectivo' && recibidoVal < cartTotals.total) {
        showToast('El dinero recibido es inferior al total a pagar.', 'warning');
        return;
    }
    
    const checkoutData = {
        clienteId: state.currentCustomer.id,
        metodoPago: state.checkoutMethod,
        montoRecibido: state.checkoutMethod === 'efectivo' ? recibidoVal : cartTotals.total,
        cambio: state.checkoutMethod === 'efectivo' ? (recibidoVal - cartTotals.total) : 0,
        notes: document.getElementById('pos-notes').value.trim(),
        detalles: state.cart.map(item => ({
            productoId: item.productoId,
            cantidad: item.cantidad,
            precioUnitario: item.precioVenta
        }))
    };
    
    try {
        const response = await apiFetch('/Facturas', {
            method: 'POST',
            body: JSON.stringify(checkoutData)
        });
        
        closeModal('modal-checkout');
        showToast('¡Venta realizada con éxito!', 'success');
        
        // Cargar datos de la boleta para el PDF y preview
        loadInvoiceReceipt(response.facturaId);
        
        // Reiniciar POS
        initPOSMode();
    } catch (error) {
        showToast(error.message, 'error');
    }
});

// ============================================================
//  WEBCAM QR/BARCODE SCANNER
// ============================================================

document.getElementById('pos-btn-camera').addEventListener('click', () => {
    showModal('modal-camera-scan');
    
    // Iniciar html5-qrcode
    html5QrcodeScanner = new Html5Qrcode("qr-reader");
    const config = { fps: 15, qrbox: { width: 280, height: 160 } };
    
    html5QrcodeScanner.start(
        { facingMode: "environment" },
        config,
        (decodedText) => {
            // Éxito al escanear
            html5QrcodeScanner.stop().then(() => {
                closeModal('modal-camera-scan');
                handleBarcodeScanned(decodedText);
            }).catch(err => console.log('Camera stop error:', err));
        },
        (errorMessage) => {
            // Omitir errores de escaneo continuo
        }
    ).catch(err => {
        showToast('No se pudo acceder a la cámara web.', 'error');
        closeModal('modal-camera-scan');
    });
});

document.getElementById('btn-close-camera').addEventListener('click', () => {
    closeModal('modal-camera-scan');
});

// ============================================================
//  FACTURA COMPROBANTE TICKET & PDF (jsPDF)
// ============================================================

let currentReceiptData = null;

async function loadInvoiceReceipt(facturaId) {
    try {
        const f = await apiFetch(`/Facturas/${facturaId}`);
        currentReceiptData = f;
        
        const preview = document.getElementById('ticket-preview-box');
        
        // Estructura en texto plano tipo Ticket
        const fecha = new Date(f.fecha).toLocaleString('es-ES');
        let detailLines = '';
        
        f.detalles.forEach(d => {
            const prodNombre = d.producto?.nombre.substring(0, 20).padEnd(20, ' ');
            const cantStr = parseFloat(d.cantidad).toString().padStart(4, ' ');
            const totStr = formatMoney(d.total).padStart(10, ' ');
            detailLines += `${prodNombre} x${cantStr} ${totStr}\n`;
        });
        
        const ticketHTML = `
========================================
         POS MINI SUPERMERCADO
              NIT 900.123.456-1
          Calle 50 #10-20, Bogotá
========================================
Factura Nro: ${f.numeroFactura}
Fecha: ${fecha}
Cajero: ${f.usuario?.nombre || 'General'}
Cliente: ${f.cliente?.nombre || 'Consumidor Final'}
Doc: ${f.cliente?.tipoDoc} ${f.cliente?.numeroDoc || '0000000'}
========================================
Artículos            Cant.      Total
----------------------------------------
${detailLines}----------------------------------------
Subtotal:              ${formatMoney(f.subtotal).padStart(17)}
Total IVA:             ${formatMoney(f.totalIva).padStart(17)}
TOTAL NETO:            ${formatMoney(f.total).padStart(17)}
----------------------------------------
Método de Pago:        ${f.metodoPago.toUpperCase().padStart(17)}
Recibido:              ${formatMoney(f.montoRecibido || f.total).padStart(17)}
Cambio:                ${formatMoney(f.cambio || 0).padStart(17)}
========================================
       ¡Gracias por su preferencia!
        Desarrollado para POS Super
========================================
        `.trim();
        
        preview.textContent = ticketHTML;
        showModal('modal-receipt');
    } catch (e) {
        showToast('Error cargando comprobante.', 'error');
    }
}

// Generación y Descarga de PDF con jsPDF
document.getElementById('btn-download-pdf').addEventListener('click', () => {
    if (!currentReceiptData) return;
    const f = currentReceiptData;
    
    const { jsPDF } = window.jspdf;
    
    // Usamos formato ticket de 80mm de ancho.
    // 80mm en puntos pt son ~ 226 pt.
    // El largo de la página se adaptará a la cantidad de productos.
    const itemHeight = 6; 
    const baseHeight = 120;
    const docHeight = baseHeight + (f.detalles.length * itemHeight);
    
    const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: [80, Math.max(docHeight, 150)]
    });
    
    // Fuentes monoespaciadas para simular impresora térmica
    doc.setFont("courier", "bold");
    doc.setFontSize(10);
    
    doc.text("POS MINI SUPERMERCADO", 40, 10, { align: "center" });
    doc.setFont("courier", "normal");
    doc.setFontSize(8);
    doc.text("NIT: 900.123.456-1", 40, 14, { align: "center" });
    doc.text("Calle 50 #10-20, Bogotá", 40, 18, { align: "center" });
    doc.text("Tel: 601-334455", 40, 22, { align: "center" });
    
    doc.text("----------------------------------------", 40, 26, { align: "center" });
    doc.text(`Factura Nro: ${f.numeroFactura}`, 4, 30);
    doc.text(`Fecha: ${new Date(f.fecha).toLocaleString()}`, 4, 34);
    doc.text(`Cajero: ${f.usuario?.nombre || 'Cajero'}`, 4, 38);
    doc.text(`Cliente: ${f.cliente?.nombre}`, 4, 42);
    doc.text(`Doc: ${f.cliente?.tipoDoc} ${f.cliente?.numeroDoc || '0000000'}`, 4, 46);
    doc.text("----------------------------------------", 40, 50, { align: "center" });
    
    doc.text("Artículos            Cant.      Total", 4, 54);
    doc.text("----------------------------------------", 40, 58, { align: "center" });
    
    let y = 62;
    f.detalles.forEach(d => {
        const nombre = d.producto?.nombre.substring(0, 18) || 'Producto';
        const cant = parseFloat(d.cantidad).toString();
        const total = formatMoney(d.total);
        
        doc.text(nombre, 4, y);
        doc.text(`x${cant}`, 45, y);
        doc.text(total, 76, y, { align: "right" });
        y += 5;
    });
    
    doc.text("----------------------------------------", 40, y, { align: "center" });
    y += 4;
    
    doc.text(`Subtotal:`, 4, y);
    doc.text(formatMoney(f.subtotal), 76, y, { align: "right" });
    y += 4;
    
    doc.text(`Total IVA:`, 4, y);
    doc.text(formatMoney(f.totalIva), 76, y, { align: "right" });
    y += 4;
    
    doc.setFont("courier", "bold");
    doc.text(`TOTAL NETO:`, 4, y);
    doc.text(formatMoney(f.total), 76, y, { align: "right" });
    doc.setFont("courier", "normal");
    y += 5;
    
    doc.text("----------------------------------------", 40, y, { align: "center" });
    y += 4;
    doc.text(`Pago: ${f.metodoPago.toUpperCase()}`, 4, y);
    y += 4;
    doc.text(`Recibido:`, 4, y);
    doc.text(formatMoney(f.montoRecibido || f.total), 76, y, { align: "right" });
    y += 4;
    doc.text(`Cambio:`, 4, y);
    doc.text(formatMoney(f.cambio || 0), 76, y, { align: "right" });
    y += 6;
    
    doc.text("========================================", 40, y, { align: "center" });
    y += 4;
    doc.setFont("courier", "bold");
    doc.text("¡GRACIAS POR SU COMPRA!", 40, y, { align: "center" });
    y += 4;
    doc.setFont("courier", "normal");
    doc.text("Conserve este comprobante", 40, y, { align: "center" });
    
    doc.save(`factura_${f.numeroFactura}.pdf`);
    showToast('Factura descargada en PDF.', 'success');
});

// ============================================================
//  PRODUCTOS CRUD MODULE
// ============================================================

const productForm = document.getElementById('product-form');
const crudProductsSearch = document.getElementById('crud-products-search');

async function loadProductsCRUD() {
    const tbody = document.getElementById('crud-products-tbody');
    try {
        const query = crudProductsSearch.value.trim();
        const endpoint = query ? `/Productos?search=${encodeURIComponent(query)}` : '/Productos';
        const list = await apiFetch(endpoint);
        
        state.products = list; // Recache
        populateFormDropdowns();
        
        if (list.length === 0) {
            tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; color: var(--text-secondary);">No se encontraron productos registrados.</td></tr>';
            return;
        }
        
        tbody.innerHTML = list.map(p => `
            <tr>
                <td><strong>${p.codigoBarras || 'S/N'}</strong></td>
                <td>${p.nombre}</td>
                <td>${p.categoria?.nombre || 'General'}</td>
                <td style="text-align: right;">${formatMoney(p.precioCompra)}</td>
                <td style="text-align: right; font-weight: 600; color: var(--accent-primary);">${formatMoney(p.precioVenta)}</td>
                <td style="text-align: right; font-weight: bold; color: ${p.stockActual <= p.stockMinimo ? 'var(--color-danger)' : 'var(--text-primary)'}">
                    ${parseFloat(p.stockActual)}
                </td>
                <td style="text-transform: capitalize;">${p.unidadMedida}</td>
                <td>${p.impuesto?.nombre || 'Exento'} (${p.impuesto?.porcentaje ?? 0}%)</td>
                <td>
                    <div class="table-actions">
                        <button class="btn-table-action edit" onclick="editProduct(${p.id})" title="Editar"><i class="fa-solid fa-pen"></i></button>
                        <button class="btn-table-action delete" onclick="deleteProduct(${p.id})" title="Eliminar"><i class="fa-solid fa-trash-can"></i></button>
                    </div>
                </td>
            </tr>
        `).join('');
    } catch (e) {
        showToast('Error cargando catálogo de productos.', 'error');
    }
}

// Filtro de búsqueda CRUD productos
crudProductsSearch.addEventListener('input', () => {
    loadProductsCRUD();
});

// Botón Nuevo Producto
document.getElementById('crud-products-btn-add').addEventListener('click', () => {
    document.getElementById('product-form').reset();
    document.getElementById('product-id').value = '';
    document.getElementById('modal-product-title').textContent = 'Registrar Producto';
    document.getElementById('product-stock').disabled = false; // Permitir stock inicial
    showModal('modal-product');
});

// Guardar / Editar Producto Form Submit
productForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('product-id').value;
    
    const productPayload = {
        id: id ? parseInt(id) : 0,
        codigoBarras: document.getElementById('product-barcode').value.trim() || null,
        nombre: document.getElementById('product-name').value.trim(),
        descripcion: document.getElementById('product-description').value.trim() || null,
        categoriaId: parseInt(document.getElementById('product-category').value) || null,
        proveedorId: parseInt(document.getElementById('product-supplier').value) || null,
        impuestoId: parseInt(document.getElementById('product-tax').value) || 1,
        precioCompra: parseFloat(document.getElementById('product-compra').value) || 0,
        precioVenta: parseFloat(document.getElementById('product-venta').value) || 0,
        stockActual: parseFloat(document.getElementById('product-stock').value) || 0,
        stockMinimo: parseFloat(document.getElementById('product-minimo').value) || 0,
        unidadMedida: document.getElementById('product-measure').value,
        imagenUrl: document.getElementById('product-image').value.trim() || null,
        activo: true
    };
    
    try {
        if (id) {
            // Actualización
            await apiFetch(`/Productos/${id}`, {
                method: 'PUT',
                body: JSON.stringify(productPayload)
            });
            showToast('Producto actualizado exitosamente.', 'success');
        } else {
            // Registro nuevo
            await apiFetch('/Productos', {
                method: 'POST',
                body: JSON.stringify(productPayload)
            });
            showToast('Producto registrado exitosamente.', 'success');
        }
        
        closeModal('modal-product');
        loadProductsCRUD();
        loadInitialData(); // Actualizar listas cacheadas
    } catch (error) {
        showToast(error.message, 'error');
    }
});

// Abrir edición de producto
window.editProduct = async function(id) {
    try {
        const p = await apiFetch(`/Productos/${id}`);
        document.getElementById('product-id').value = p.id;
        document.getElementById('product-barcode').value = p.codigoBarras || '';
        document.getElementById('product-name').value = p.nombre;
        document.getElementById('product-category').value = p.categoriaId || '';
        document.getElementById('product-supplier').value = p.proveedorId || '';
        document.getElementById('product-compra').value = p.precioCompra;
        document.getElementById('product-venta').value = p.precioVenta;
        document.getElementById('product-stock').value = p.stockActual;
        
        // No permitimos editar el stock inicial directamente sin dejar registro de ajuste en la base de datos
        // pero sí lo dejamos en el formulario para ajuste de inventario manual (nuestro controller lo detecta y crea el movimiento de inventario).
        
        document.getElementById('product-minimo').value = p.stockMinimo;
        document.getElementById('product-measure').value = p.unidadMedida;
        document.getElementById('product-tax').value = p.impuestoId;
        document.getElementById('product-image').value = p.imagenUrl || '';
        document.getElementById('product-description').value = p.descripcion || '';
        
        document.getElementById('modal-product-title').textContent = 'Editar Producto';
        showModal('modal-product');
    } catch (e) {
        showToast('Error cargando detalles del producto.', 'error');
    }
};

window.deleteProduct = async function(id) {
    if (confirm('¿Está seguro de eliminar (desactivar) este producto? No aparecerá en la caja POS.')) {
        try {
            await apiFetch(`/Productos/${id}`, { method: 'DELETE' });
            showToast('Producto desactivado correctamente.', 'success');
            loadProductsCRUD();
            loadInitialData();
        } catch (e) {
            showToast(e.message, 'error');
        }
    }
};

// ============================================================
//  CATEGORIES CRUD MODULE
// ============================================================

const categoryForm = document.getElementById('category-form');

async function loadCategoriesCRUD() {
    const tbody = document.getElementById('crud-categories-tbody');
    try {
        const list = await apiFetch('/Categorias/all');
        if (list.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: var(--text-secondary);">No hay categorías registradas.</td></tr>';
            return;
        }
        
        tbody.innerHTML = list.map(c => `
            <tr style="opacity: ${c.activo ? '1' : '0.5'}">
                <td>${c.id}</td>
                <td><strong>${c.nombre}</strong></td>
                <td>${c.descripcion || 'Sin descripción'}</td>
                <td>${c.impuesto?.nombre || 'Exento'} (${c.impuesto?.porcentaje ?? 0}%)</td>
                <td>
                    <div class="table-actions">
                        ${c.activo ? `
                            <button class="btn-table-action edit" onclick="editCategory(${c.id})" title="Editar"><i class="fa-solid fa-pen"></i></button>
                            <button class="btn-table-action delete" onclick="deleteCategory(${c.id})" title="Eliminar"><i class="fa-solid fa-trash-can"></i></button>
                        ` : '<span style="font-size: 12px; color: var(--text-secondary);">Inactiva</span>'}
                    </div>
                </td>
            </tr>
        `).join('');
    } catch (e) {
        showToast('Error cargando categorías.', 'error');
    }
}

document.getElementById('crud-categories-btn-add').addEventListener('click', () => {
    categoryForm.reset();
    document.getElementById('category-id').value = '';
    document.getElementById('modal-category-title').textContent = 'Registrar Categoría';
    showModal('modal-category');
});

categoryForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('category-id').value;
    
    const payload = {
        id: id ? parseInt(id) : 0,
        nombre: document.getElementById('category-name').value.trim(),
        impuestoId: parseInt(document.getElementById('category-tax').value) || 1,
        descripcion: document.getElementById('category-description').value.trim() || null,
        activo: true
    };
    
    try {
        if (id) {
            await apiFetch(`/Categorias/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
            showToast('Categoría actualizada.', 'success');
        } else {
            await apiFetch('/Categorias', { method: 'POST', body: JSON.stringify(payload) });
            showToast('Categoría creada exitosamente.', 'success');
        }
        closeModal('modal-category');
        loadCategoriesCRUD();
        loadInitialData();
    } catch (error) {
        showToast(error.message, 'error');
    }
});

window.editCategory = async function(id) {
    try {
        const c = await apiFetch(`/Categorias/${id}`);
        document.getElementById('category-id').value = c.id;
        document.getElementById('category-name').value = c.nombre;
        document.getElementById('category-tax').value = c.impuestoId;
        document.getElementById('category-description').value = c.descripcion || '';
        document.getElementById('modal-category-title').textContent = 'Editar Categoría';
        showModal('modal-category');
    } catch (e) {
        showToast('Error al cargar la categoría.', 'error');
    }
};

window.deleteCategory = async function(id) {
    if (confirm('¿Desea desactivar esta categoría?')) {
        try {
            await apiFetch(`/Categorias/${id}`, { method: 'DELETE' });
            showToast('Categoría desactivada.', 'success');
            loadCategoriesCRUD();
            loadInitialData();
        } catch (e) {
            showToast(e.message, 'error');
        }
    }
};

// ============================================================
//  CLIENTS CRUD MODULE
// ============================================================

const clientForm = document.getElementById('client-form');

async function loadClientsCRUD() {
    const tbody = document.getElementById('crud-clients-tbody');
    try {
        const list = await apiFetch('/Clientes/all');
        if (list.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: var(--text-secondary);">No hay clientes registrados.</td></tr>';
            return;
        }
        
        tbody.innerHTML = list.map(c => `
            <tr style="opacity: ${c.activo ? '1' : '0.5'}">
                <td><span class="badge badge-warning">${c.tipoDoc}</span> <strong>${c.numeroDoc || '0000000'}</strong></td>
                <td>${c.nombre}</td>
                <td>${c.telefono || 'Sin teléfono'}</td>
                <td>${c.email || 'Sin email'}</td>
                <td>${c.direccion || 'Sin dirección'}</td>
                <td>
                    <div class="table-actions">
                        ${(c.activo && c.id !== 1) ? `
                            <button class="btn-table-action edit" onclick="editClient(${c.id})" title="Editar"><i class="fa-solid fa-pen"></i></button>
                            <button class="btn-table-action delete" onclick="deleteClient(${c.id})" title="Eliminar"><i class="fa-solid fa-trash-can"></i></button>
                        ` : c.id === 1 ? '<span style="font-size: 11px; color: var(--text-secondary);">Protegido</span>' : '<span style="font-size: 11px; color: var(--text-secondary);">Inactivo</span>'}
                    </div>
                </td>
            </tr>
        `).join('');
    } catch (e) {
        showToast('Error cargando clientes.', 'error');
    }
}

document.getElementById('crud-clients-btn-add').addEventListener('click', () => {
    clientForm.reset();
    document.getElementById('client-id').value = '';
    document.getElementById('modal-client-title').textContent = 'Registrar Cliente';
    showModal('modal-client');
});

clientForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('client-id').value;
    
    const payload = {
        id: id ? parseInt(id) : 0,
        tipoDoc: document.getElementById('client-doc-type').value,
        numeroDoc: document.getElementById('client-doc-num').value.trim() || null,
        nombre: document.getElementById('client-name').value.trim(),
        telefono: document.getElementById('client-phone').value.trim() || null,
        email: document.getElementById('client-email').value.trim() || null,
        direccion: document.getElementById('client-address').value.trim() || null,
        activo: true
    };
    
    try {
        if (id) {
            await apiFetch(`/Clientes/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
            showToast('Cliente actualizado.', 'success');
        } else {
            await apiFetch('/Clientes', { method: 'POST', body: JSON.stringify(payload) });
            showToast('Cliente creado.', 'success');
        }
        closeModal('modal-client');
        loadClientsCRUD();
        loadInitialData();
    } catch (error) {
        showToast(error.message, 'error');
    }
});

window.editClient = async function(id) {
    try {
        const c = await apiFetch(`/Clientes/${id}`);
        document.getElementById('client-id').value = c.id;
        document.getElementById('client-doc-type').value = c.tipoDoc;
        document.getElementById('client-doc-num').value = c.numeroDoc || '';
        document.getElementById('client-name').value = c.nombre;
        document.getElementById('client-phone').value = c.telefono || '';
        document.getElementById('client-email').value = c.email || '';
        document.getElementById('client-address').value = c.direccion || '';
        document.getElementById('modal-client-title').textContent = 'Editar Cliente';
        showModal('modal-client');
    } catch (e) {
        showToast('Error cargando cliente.', 'error');
    }
};

window.deleteClient = async function(id) {
    if (confirm('¿Desea desactivar este cliente?')) {
        try {
            await apiFetch(`/Clientes/${id}`, { method: 'DELETE' });
            showToast('Cliente inhabilitado correctamente.', 'success');
            loadClientsCRUD();
            loadInitialData();
        } catch (e) {
            showToast(e.message, 'error');
        }
    }
};

// ============================================================
//  PROVEEDORES CRUD MODULE
// ============================================================

const supplierForm = document.getElementById('supplier-form');

async function loadSuppliersCRUD() {
    const tbody = document.getElementById('crud-suppliers-tbody');
    try {
        const list = await apiFetch('/Proveedores/all');
        if (list.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; color: var(--text-secondary);">No hay proveedores registrados.</td></tr>';
            return;
        }
        
        tbody.innerHTML = list.map(s => `
            <tr style="opacity: ${s.activo ? '1' : '0.5'}">
                <td>${s.id}</td>
                <td><strong>${s.nombre}</strong></td>
                <td>${s.contacto || 'Sin contacto'}</td>
                <td>${s.telefono || 'Sin teléfono'}</td>
                <td>${s.email || 'Sin email'}</td>
                <td>${s.direccion || 'Sin dirección'}</td>
                <td>
                    <div class="table-actions">
                        ${s.activo ? `
                            <button class="btn-table-action edit" onclick="editSupplier(${s.id})" title="Editar"><i class="fa-solid fa-pen"></i></button>
                            <button class="btn-table-action delete" onclick="deleteSupplier(${s.id})" title="Eliminar"><i class="fa-solid fa-trash-can"></i></button>
                        ` : '<span style="font-size: 11px; color: var(--text-secondary);">Inactivo</span>'}
                    </div>
                </td>
            </tr>
        `).join('');
    } catch (e) {
        showToast('Error cargando proveedores.', 'error');
    }
}

document.getElementById('crud-suppliers-btn-add').addEventListener('click', () => {
    supplierForm.reset();
    document.getElementById('supplier-id').value = '';
    document.getElementById('modal-supplier-title').textContent = 'Registrar Proveedor';
    showModal('modal-supplier');
});

supplierForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('supplier-id').value;
    
    const payload = {
        id: id ? parseInt(id) : 0,
        nombre: document.getElementById('supplier-name').value.trim(),
        contacto: document.getElementById('supplier-contact').value.trim() || null,
        telefono: document.getElementById('supplier-phone').value.trim() || null,
        email: document.getElementById('supplier-email').value.trim() || null,
        direccion: document.getElementById('supplier-address').value.trim() || null,
        activo: true
    };
    
    try {
        if (id) {
            await apiFetch(`/Proveedores/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
            showToast('Proveedor actualizado.', 'success');
        } else {
            await apiFetch('/Proveedores', { method: 'POST', body: JSON.stringify(payload) });
            showToast('Proveedor registrado exitosamente.', 'success');
        }
        closeModal('modal-supplier');
        loadSuppliersCRUD();
        loadInitialData();
    } catch (error) {
        showToast(error.message, 'error');
    }
});

window.editSupplier = async function(id) {
    try {
        const s = await apiFetch(`/Proveedores/${id}`);
        document.getElementById('supplier-id').value = s.id;
        document.getElementById('supplier-name').value = s.nombre;
        document.getElementById('supplier-contact').value = s.contacto || '';
        document.getElementById('supplier-phone').value = s.telefono || '';
        document.getElementById('supplier-email').value = s.email || '';
        document.getElementById('supplier-address').value = s.direccion || '';
        document.getElementById('modal-supplier-title').textContent = 'Editar Proveedor';
        showModal('modal-supplier');
    } catch (e) {
        showToast('Error cargando proveedor.', 'error');
    }
};

window.deleteSupplier = async function(id) {
    if (confirm('¿Desea desactivar este proveedor?')) {
        try {
            await apiFetch(`/Proveedores/${id}`, { method: 'DELETE' });
            showToast('Proveedor inhabilitado.', 'success');
            loadSuppliersCRUD();
            loadInitialData();
        } catch (e) {
            showToast(e.message, 'error');
        }
    }
};

// ============================================================
//  SHIFTS / TURNOS HISTORIAL
// ============================================================

async function loadShiftsCRUD() {
    const tbody = document.getElementById('turnos-tbody');
    try {
        const list = await apiFetch('/Turnos/historial');
        if (list.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; color: var(--text-secondary);">No se registran turnos de caja en el histórico.</td></tr>';
            return;
        }
        
        tbody.innerHTML = list.map(t => `
            <tr>
                <td>${t.id}</td>
                <td><strong>${t.usuario?.nombre}</strong></td>
                <td>${new Date(t.apertura).toLocaleString()}</td>
                <td>${t.cierre ? new Date(t.cierre).toLocaleString() : '—'}</td>
                <td style="text-align: right;">${formatMoney(t.montoInicial)}</td>
                <td style="text-align: right;">${t.montoCierre ? formatMoney(t.montoCierre) : '—'}</td>
                <td>
                    <span class="badge ${t.estado === 'abierto' ? 'badge-success' : 'badge-danger'}">
                        ${t.estado.toUpperCase()}
                    </span>
                </td>
            </tr>
        `).join('');
    } catch (e) {
        showToast('Error cargando historial de turnos.', 'error');
    }
}

// ============================================================
//  SALES HISTORY & COMPROBANTES
// ============================================================

const startFilter = document.getElementById('history-filter-start');
const endFilter = document.getElementById('history-filter-end');

async function loadSalesHistory() {
    const tbody = document.getElementById('history-tbody');
    try {
        const start = startFilter.value;
        const end = endFilter.value;
        
        let endpoint = '/Facturas';
        if (start || end) {
            endpoint += `?fechaInicio=${start}&fechaFin=${end}`;
        }
        
        const list = await apiFetch(endpoint);
        if (list.length === 0) {
            tbody.innerHTML = '<tr><td colspan="10" style="text-align: center; color: var(--text-secondary);">No se registran comprobantes en el periodo.</td></tr>';
            return;
        }
        
        tbody.innerHTML = list.map(f => `
            <tr style="opacity: ${f.estado === 'anulada' ? '0.5' : '1'}">
                <td><strong>${f.numeroFactura}</strong></td>
                <td>${new Date(f.fecha).toLocaleString()}</td>
                <td>${f.cliente?.nombre}</td>
                <td>${f.usuario?.nombre}</td>
                <td style="text-transform: uppercase; font-size: 12px;">${f.metodoPago}</td>
                <td style="text-align: right;">${formatMoney(f.subtotal)}</td>
                <td style="text-align: right;">${formatMoney(f.totalIva)}</td>
                <td style="text-align: right; font-weight: 600;">${formatMoney(f.total)}</td>
                <td>
                    <span class="badge ${f.estado === 'pagada' ? 'badge-success' : f.estado === 'anulada' ? 'badge-danger' : 'badge-warning'}">
                        ${f.estado.toUpperCase()}
                    </span>
                </td>
                <td>
                    <div class="table-actions">
                        <button class="btn-table-action view" onclick="loadInvoiceReceipt(${f.id})" title="Ver Comprobante"><i class="fa-solid fa-eye"></i></button>
                        ${f.estado === 'pagada' ? `
                            <button class="btn-table-action delete" onclick="voidInvoice(${f.id})" title="Anular Factura"><i class="fa-solid fa-ban"></i></button>
                        ` : ''}
                    </div>
                </td>
            </tr>
        `).join('');
    } catch (e) {
        showToast('Error cargando historial de comprobantes.', 'error');
    }
}

document.getElementById('history-btn-filter').addEventListener('click', loadSalesHistory);

window.voidInvoice = async function(id) {
    if (confirm('¿Está seguro de ANULAR esta factura? Se reintegrará el stock y se registrará la cancelación en inventario.')) {
        try {
            await apiFetch(`/Facturas/${id}/anular`, { method: 'POST' });
            showToast('Factura anulada y stock retornado.', 'success');
            loadSalesHistory();
            loadInitialData(); // Actualizar catálogo local
        } catch (e) {
            showToast(e.message, 'error');
        }
    }
};

// ============================================================
//  ON APP LAUNCH
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
    // Configurar fechas iniciales del historial
    const today = new Date().toISOString().split('T')[0];
    startFilter.value = today;
    endFilter.value = today;
    
    // Autenticar e inicializar
    checkAuth();
});
