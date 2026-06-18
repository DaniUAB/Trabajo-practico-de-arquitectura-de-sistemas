(function () {
    "use strict";

    let ventas = [];
    let companies = [];
    let productos = [];
    let branchMap = new Map();
    let productoStats = new Map();

    // ── Variables para inventario ──
    let productosInventario = [];
    let productoSeleccionadoId = null;

    window.initReportes = async function () {
        configurarTabs();
        await cargarDatosReales();
        renderGeneral();
        renderSupermercados();
        renderSucursales();
        await cargarProductosInventario();
        configurarFiltros();
        
        document.getElementById("btn-refresh-reportes")
            ?.addEventListener("click", async () => {
                ventas = [];
                companies = [];
                productos = [];
                branchMap.clear();
                productoStats.clear();
                await cargarDatosReales();
                renderGeneral();
                renderSupermercados();
                renderSucursales();
                await cargarProductosInventario();
            });
    };

    // ── Tabs ─────────────────────────────────────────────────────────────────
    function configurarTabs() {
        document.querySelectorAll(".reportes-tab-btn").forEach(btn => {
            btn.addEventListener("click", () => {
                document.querySelectorAll(".reportes-tab-btn").forEach(b => b.classList.remove("active"));
                document.querySelectorAll(".reportes-section").forEach(s => s.classList.add("d-none"));
                btn.classList.add("active");
                document.getElementById(`section-${btn.dataset.section}`)?.classList.remove("d-none");
                
                if (btn.dataset.section === "inventario") {
                    if (productosInventario.length > 0 && productoSeleccionadoId) {
                        renderInventarioProducto(productoSeleccionadoId);
                    } else {
                        cargarProductosInventario();
                    }
                }
            });
        });
    }

    // ── Carga de datos reales ──────────────────────────────────────────────
    async function cargarDatosReales() {
        try {
            const [ventasRes, companiesRes, productosRes, agenciasRes] = await Promise.all([
                window.api("/sales"),
                window.api("/companies"),
                window.api("/products"),
                window.api("/inventory/agencias").catch(() => [])
            ]);
            
            ventas = ventasRes || [];
            companies = companiesRes || [];
            productos = productosRes || [];
            const agencias = agenciasRes || [];
            
            console.log("📊 Datos cargados:", {
                ventas: ventas.length,
                companies: companies.length,
                productos: productos.length,
                agencias: agencias.length
            });

            // Construir branchMap combinando companies y agencias
            branchMap.clear();
            
            for (const c of companies) {
                for (const b of (c.branches || [])) {
                    branchMap.set(b.id, {
                        nombre: b.nombre,
                        ciudad: b.ciudad || "Sin ciudad",
                        companyId: c.id,
                        companyNombre: c.nombre,
                    });
                }
            }
            
            for (const a of agencias) {
                if (!branchMap.has(a.id)) {
                    let companyNombre = "Sin supermercado";
                    for (const c of companies) {
                        if (c.branches?.some(b => b.id === a.id)) {
                            companyNombre = c.nombre;
                            break;
                        }
                    }
                    
                    branchMap.set(a.id, {
                        nombre: a.nombre,
                        ciudad: "Sin ciudad",
                        companyId: a.id,
                        companyNombre: companyNombre,
                    });
                }
            }
            
            console.log("🏢 Sucursales:", Array.from(branchMap.values()).map(b => b.nombre));

        } catch (e) {
            console.error("❌ Error cargando datos:", e);
            window.mostrarNotificacion("Error cargando datos: " + e.message, "error");
            
            ventas = [];
            companies = [];
            productos = [];
        }

        productoStats.clear();
        for (const v of ventas) {
            for (const item of (v.items || [])) {
                const pid = item.producto_id || item.productId;
                if (!pid) continue;
                
                const prev = productoStats.get(pid) || { 
                    nombre: item.producto_nombre || item.nombre || `Producto ${pid}`, 
                    unidades: 0, 
                    ingresos: 0 
                };
                prev.unidades += item.cantidad || 0;
                prev.ingresos += parseFloat(item.subtotal || 0);
                productoStats.set(pid, prev);
            }
        }
    }

    // ═══════════════════════════════════════════════════════════════════
    // 📦 INVENTARIO - CON STOCK REAL
    // ═══════════════════════════════════════════════════════════════════

    async function obtenerStockReal(productoId) {
        try {
            const stockData = await window.api("/inventory/stock");
            
            if (!stockData || stockData.length === 0) {
                return null;
            }
            
            const stockProducto = stockData.filter(item => item.producto_id === productoId);
            
            if (stockProducto.length === 0) {
                return null;
            }
            
            const existenciasMap = new Map();
            
            for (const item of stockProducto) {
                const agenciaId = item.agencia_id;
                const cantidad = item.cantidad || 0;
                
                if (cantidad > 0) {
                    const branch = branchMap.get(agenciaId);
                    
                    const key = agenciaId || "sin-sucursal";
                    if (!existenciasMap.has(key)) {
                        existenciasMap.set(key, {
                            supermercado: branch?.companyNombre || "Sin supermercado",
                            sucursal: branch?.nombre || "Sin sucursal",
                            cantidad: 0
                        });
                    }
                    existenciasMap.get(key).cantidad += cantidad;
                }
            }
            
            const existenciasFinal = Array.from(existenciasMap.values());
            
            if (existenciasFinal.length > 0 && existenciasFinal.some(e => e.cantidad > 0)) {
                return existenciasFinal;
            }
            
            return null;
        } catch (error) {
            console.warn("⚠️ Error obteniendo stock real:", error.message);
            return null;
        }
    }

    async function cargarProductosInventario() {
        try {
            const productosRes = await window.api("/products");
            productosInventario = productosRes || [];
            
            const selector = document.getElementById("selector-producto-inventario");
            if (selector) {
                if (productosInventario.length === 0) {
                    selector.innerHTML = '<option value="">No hay productos disponibles</option>';
                    return;
                }
                
                let options = '<option value="">Selecciona un producto...</option>';
                productosInventario.forEach(p => {
                    const nombre = p.nombre || p.name || "Producto sin nombre";
                    options += `<option value="${p.id}">${esc(nombre)}</option>`;
                });
                selector.innerHTML = options;
                
                const lechePil = productosInventario.find(p => {
                    const nombre = (p.nombre || p.name || "").toLowerCase();
                    return nombre.includes("leche entera pil") || 
                           nombre.includes("leche pil") || 
                           nombre.includes("leche entera");
                });
                
                if (lechePil) {
                    selector.value = lechePil.id;
                    productoSeleccionadoId = lechePil.id;
                    await renderInventarioProducto(lechePil.id);
                } else if (productosInventario.length > 0) {
                    selector.value = productosInventario[0].id;
                    productoSeleccionadoId = productosInventario[0].id;
                    await renderInventarioProducto(productosInventario[0].id);
                }
                
                selector.addEventListener("change", async function() {
                    if (this.value) {
                        productoSeleccionadoId = this.value;
                        await renderInventarioProducto(this.value);
                    } else {
                        limpiarVistaInventario("Selecciona un producto para ver su distribución");
                    }
                });
            }
        } catch (error) {
            console.error("❌ Error cargando productos:", error);
            const selector = document.getElementById("selector-producto-inventario");
            if (selector) {
                selector.innerHTML = '<option value="">Error al cargar productos</option>';
            }
        }
    }

    // ── FUNCIÓN PARA NORMALIZAR MÉTODO DE PAGO ──
    function normalizarMetodoPago(metodo) {
        if (!metodo) return "No especificado";
        const m = metodo.toLowerCase();
        if (m === "efectivo") return "Efectivo";
        if (m === "qr_transferencia" || m === "transferencia" || m === "qr") return "QR/Transferencia";
        if (m === "tarjeta") return "Tarjeta";
        return metodo;
    }

    // ── RENDERIZAR PRODUCTO SELECCIONADO ──
    async function renderInventarioProducto(productoId) {
        try {
            console.log("🔍 Renderizando producto:", productoId);
            
            const producto = productosInventario.find(p => p.id === productoId);
            if (!producto) {
                limpiarVistaInventario("Producto no encontrado");
                return;
            }

            const nombreProducto = producto.nombre || producto.name || "Producto";
            console.log("📦 Producto seleccionado:", nombreProducto);

            // Obtener stock REAL
            const stockReal = await obtenerStockReal(productoId);
            let existenciasFinal = [];
            
            if (stockReal && stockReal.length > 0 && stockReal.some(e => e.cantidad > 0)) {
                existenciasFinal = stockReal;
                console.log(`📦 Stock real para "${nombreProducto}":`, existenciasFinal);
            } else {
                console.warn(`⚠️ No hay stock real para "${nombreProducto}"`);
                limpiarVistaInventario(`No hay stock registrado para "${nombreProducto}"`);
                return;
            }

            // ── VENTAS DEL MES ──
            const ahora = new Date();
            const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
            const finMes = new Date(ahora.getFullYear(), ahora.getMonth() + 1, 0);
            
            const inicioMesStr = inicioMes.toISOString().split('T')[0];
            const finMesStr = finMes.toISOString().split('T')[0];
            
            console.log(`📅 Ventas del mes: ${inicioMesStr} al ${finMesStr}`);

            // Filtrar ventas del mes
            const ventasDelMes = ventas.filter(v => {
                const fechaVenta = new Date(v.fecha).toISOString().split('T')[0];
                return fechaVenta >= inicioMesStr && fechaVenta <= finMesStr;
            });

            console.log(`📊 Ventas en el mes: ${ventasDelMes.length}`);

            // Filtrar transacciones del producto
            const transacciones = [];
            for (const v of ventasDelMes) {
                if (!v.items || v.items.length === 0) continue;
                
                // Calcular proporción del IVA para este producto
                const totalVenta = parseFloat(v.total || 0);
                const subtotalVenta = parseFloat(v.subtotal || 0);
                const ivaVenta = totalVenta - subtotalVenta;
                
                for (const item of v.items) {
                    const pid = item.producto_id || item.productId;
                    if (pid === productoId) {
                        const branchId = v.agencia_id || v.branchId || v.sucursal_id;
                        const branch = branchMap.get(branchId);
                        
                        const metodoOriginal = v.metodo_pago || "No especificado";
                        const metodoNormalizado = normalizarMetodoPago(metodoOriginal);
                        
                        // Calcular subtotal del item
                        const subtotalItem = parseFloat(item.subtotal || 0);
                        // Proporcionalmente, calcular el IVA del item
                        const ivaItem = subtotalVenta > 0 ? (subtotalItem / subtotalVenta) * ivaVenta : 0;
                        const totalItem = subtotalItem + ivaItem;
                        
                        // Formatear fecha para mostrar
                        const fechaVenta = new Date(v.fecha);
                        const fechaStr = fechaVenta.toLocaleDateString('es-ES', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric'
                        });
                        
                        console.log(`✅ Venta: ${item.cantidad} x ${item.precio_unitario} = ${subtotalItem} (IVA: ${ivaItem.toFixed(2)})`);
                        
                        transacciones.push({
                            producto: item.producto_nombre || item.nombre || nombreProducto,
                            cantidad: parseInt(item.cantidad || 0, 10),
                            precio: parseFloat(item.precio_unitario || item.precio || 0),
                            subtotal: subtotalItem,
                            iva: ivaItem,
                            total: totalItem,
                            metodo: metodoNormalizado,
                            sucursal: branch?.nombre || "Sin sucursal",
                            fecha: fechaStr
                        });
                    }
                }
            }

            console.log(`📋 Transacciones encontradas: ${transacciones.length}`);

            // Calcular totales
            const totalTransacciones = transacciones.length;
            const totalSubtotal = transacciones.reduce((sum, t) => sum + t.subtotal, 0);
            const totalIVA = transacciones.reduce((sum, t) => sum + t.iva, 0);
            const totalIngresos = transacciones.reduce((sum, t) => sum + t.total, 0);
            
            const efectivoTotal = transacciones
                .filter(t => t.metodo === "Efectivo")
                .reduce((sum, t) => sum + t.total, 0);
            
            const qrTotal = transacciones
                .filter(t => t.metodo === "QR/Transferencia")
                .reduce((sum, t) => sum + t.total, 0);

            const tarjetaTotal = transacciones
                .filter(t => t.metodo === "Tarjeta")
                .reduce((sum, t) => sum + t.total, 0);

            const datosVentas = {
                fecha: `${inicioMesStr} al ${finMesStr}`,
                subtotal: totalSubtotal,
                iva: totalIVA,
                total: totalIngresos,
                transacciones: transacciones,
                efectivoTotal: efectivoTotal,
                qrTotal: qrTotal,
                tarjetaTotal: tarjetaTotal,
                totalTransacciones: totalTransacciones
            };

            console.log("📊 Resumen ventas del mes:", {
                subtotal: totalSubtotal,
                iva: totalIVA,
                total: totalIngresos,
                efectivo: efectivoTotal,
                qr: qrTotal,
                tarjeta: tarjetaTotal,
                transacciones: totalTransacciones
            });

            renderInventarioConDatos(nombreProducto, existenciasFinal, datosVentas);

        } catch (error) {
            console.error("❌ Error:", error);
            limpiarVistaInventario("Error al cargar datos del producto");
        }
    }

    function limpiarVistaInventario(mensaje) {
        document.getElementById("inv-producto-nombre").textContent = "Selecciona un producto";
        document.getElementById("inv-total-existencias").textContent = "0";
        document.getElementById("inv-total-foot").textContent = "0";
        document.getElementById("inv-existencias-body").innerHTML = 
            `<div class="text-center py-3 text-muted">${mensaje}</div>`;
        document.getElementById("inv-ventas-body").innerHTML = 
            `<tr><td colspan="9" class="text-center py-3 text-muted">${mensaje}</td></tr>`;
        document.getElementById("inv-total-ingresos").textContent = "Bs 0.00";
        document.getElementById("inv-efectivo-total").textContent = "Bs 0.00";
        document.getElementById("inv-tarjeta-total").textContent = "Bs 0.00";
        document.getElementById("inv-total-transacciones").textContent = "0";
        document.getElementById("inv-ventas-total").textContent = "Bs 0.00";
    }

    function renderInventarioConDatos(nombreProducto, existencias, datosVentas) {
        const totalExistencias = existencias.reduce((sum, item) => sum + item.cantidad, 0);

        document.getElementById("inv-producto-nombre").textContent = nombreProducto;
        document.getElementById("inv-total-existencias").textContent = totalExistencias;
        document.getElementById("inv-total-foot").textContent = totalExistencias;

        // ── Existencias por Sucursal ──
        const existenciasBody = document.getElementById("inv-existencias-body");
        if (existenciasBody) {
            const agrupado = {};
            existencias.forEach(item => {
                if (!agrupado[item.supermercado]) {
                    agrupado[item.supermercado] = [];
                }
                agrupado[item.supermercado].push(item);
            });

            let html = '';
            for (const [supermercado, items] of Object.entries(agrupado)) {
                const totalSuper = items.reduce((sum, i) => sum + i.cantidad, 0);
                const porcentajeSuper = totalExistencias > 0 ? ((totalSuper / totalExistencias) * 100).toFixed(1) : 0;
                
                html += `<div class="mb-2">`;
                html += `<div class="d-flex justify-content-between align-items-center fw-bold text-secondary border-bottom pb-1">`;
                html += `<span>${esc(supermercado)}</span>`;
                html += `<span class="text-muted small">${totalSuper} unidades (${porcentajeSuper}%)</span>`;
                html += `</div>`;
                
                items.forEach(item => {
                    const porcentaje = totalExistencias > 0 ? ((item.cantidad / totalExistencias) * 100).toFixed(1) : 0;
                    html += `<div class="d-flex justify-content-between align-items-center ps-3 py-1 border-bottom" style="border-color: #f0f0f0 !important;">`;
                    html += `<span>${esc(item.sucursal)}</span>`;
                    html += `<div class="d-flex align-items-center gap-3">
                        <span class="fw-semibold">${item.cantidad} unidades</span>
                        <span class="text-muted small" style="min-width:45px;">${porcentaje}%</span>
                        <div class="progress" style="width:80px;height:6px;">
                            <div class="progress-bar" role="progressbar" style="width:${porcentaje}%;background:#2a9d8f;"></div>
                        </div>
                    </div>`;
                    html += `</div>`;
                });
                html += `</div>`;
            }
            existenciasBody.innerHTML = html;
        }

        // ── Ventas del Mes ──
        document.getElementById("inv-fecha-venta").textContent = datosVentas.fecha;

        document.getElementById("inv-total-ingresos").textContent = `Bs ${datosVentas.total.toFixed(2)}`;
        document.getElementById("inv-efectivo-total").textContent = `Bs ${datosVentas.efectivoTotal.toFixed(2)}`;
        document.getElementById("inv-tarjeta-total").textContent = `Bs ${(datosVentas.qrTotal + datosVentas.tarjetaTotal).toFixed(2)}`;
        document.getElementById("inv-total-transacciones").textContent = datosVentas.totalTransacciones;

        // ── Footer de la tabla ──
        document.getElementById("inv-ventas-subtotal").textContent = `Bs ${datosVentas.subtotal.toFixed(2)}`;
        document.getElementById("inv-ventas-iva").textContent = `Bs ${datosVentas.iva.toFixed(2)}`;
        document.getElementById("inv-ventas-total").textContent = `Bs ${datosVentas.total.toFixed(2)}`;

        // ── Tabla de Ventas con Subtotal, IVA, Total ──
        const ventasBody = document.getElementById("inv-ventas-body");
        if (ventasBody) {
            if (datosVentas.transacciones.length === 0) {
                ventasBody.innerHTML = `<tr><td colspan="9" class="text-center py-3 text-muted">Sin ventas registradas en el mes</td></tr>`;
                return;
            }

            const efectivo = datosVentas.transacciones.filter(t => t.metodo === "Efectivo");
            const qr = datosVentas.transacciones.filter(t => t.metodo === "QR/Transferencia");
            const tarjeta = datosVentas.transacciones.filter(t => t.metodo === "Tarjeta");

            let html = '';
            
            if (efectivo.length > 0) {
                html += `<tr><td colspan="9" class="fw-bold text-success bg-light">💵 Ventas Efectivo (${efectivo.length})</td></tr>`;
                efectivo.forEach(t => {
                    html += `<tr>
                        <td>${esc(t.producto)}</td>
                        <td class="text-center">${t.cantidad}</td>
                        <td class="text-end">Bs ${Number(t.precio).toFixed(2)}</td>
                        <td class="text-end">Bs ${Number(t.subtotal).toFixed(2)}</td>
                        <td class="text-end">Bs ${Number(t.iva).toFixed(2)}</td>
                        <td class="text-end fw-semibold">Bs ${Number(t.total).toFixed(2)}</td>
                        <td class="text-center"><span class="badge bg-success">Efectivo</span></td>
                        <td><small>${esc(t.sucursal)}</small></td>
                        <td><small>${t.fecha}</small></td>
                    </tr>`;
                });
            }

            if (qr.length > 0) {
                html += `<tr><td colspan="9" class="fw-bold text-info bg-light">📱 QR/Transferencia (${qr.length})</td></tr>`;
                qr.forEach(t => {
                    html += `<tr>
                        <td>${esc(t.producto)}</td>
                        <td class="text-center">${t.cantidad}</td>
                        <td class="text-end">Bs ${Number(t.precio).toFixed(2)}</td>
                        <td class="text-end">Bs ${Number(t.subtotal).toFixed(2)}</td>
                        <td class="text-end">Bs ${Number(t.iva).toFixed(2)}</td>
                        <td class="text-end fw-semibold">Bs ${Number(t.total).toFixed(2)}</td>
                        <td class="text-center"><span class="badge bg-info text-dark">QR/Transferencia</span></td>
                        <td><small>${esc(t.sucursal)}</small></td>
                        <td><small>${t.fecha}</small></td>
                    </tr>`;
                });
            }

            if (tarjeta.length > 0) {
                html += `<tr><td colspan="9" class="fw-bold text-warning bg-light">💳 Ventas Tarjeta (${tarjeta.length})</td></tr>`;
                tarjeta.forEach(t => {
                    html += `<tr>
                        <td>${esc(t.producto)}</td>
                        <td class="text-center">${t.cantidad}</td>
                        <td class="text-end">Bs ${Number(t.precio).toFixed(2)}</td>
                        <td class="text-end">Bs ${Number(t.subtotal).toFixed(2)}</td>
                        <td class="text-end">Bs ${Number(t.iva).toFixed(2)}</td>
                        <td class="text-end fw-semibold">Bs ${Number(t.total).toFixed(2)}</td>
                        <td class="text-center"><span class="badge bg-warning text-dark">Tarjeta</span></td>
                        <td><small>${esc(t.sucursal)}</small></td>
                        <td><small>${t.fecha}</small></td>
                    </tr>`;
                });
            }

            ventasBody.innerHTML = html;
        }
    }

    // ── General ──────────────────────────────────────────────────────────────
    function renderGeneral() {
        const totalIngresos = ventas.reduce((s, v) => s + parseFloat(v.total || 0), 0);
        const totalVentas   = ventas.length;
        const ticketProm    = totalVentas ? totalIngresos / totalVentas : 0;
        const sucActivas    = new Set(ventas.map(v => v.agencia_id || v.branchId || v.sucursal_id)).size;

        setText("gen-total-ingresos",    `Bs ${totalIngresos.toFixed(2)}`);
        setText("gen-total-ventas",      totalVentas);
        setText("gen-ticket-promedio",   `Bs ${ticketProm.toFixed(2)}`);
        setText("gen-sucursales-activas", sucActivas);

        const sorted = [...productoStats.values()].sort((a, b) => b.ingresos - a.ingresos).slice(0, 10);
        const topEl = document.getElementById("top-productos-body");
        if (topEl) {
            if (sorted.length === 0) {
                topEl.innerHTML = `<tr><td colspan="4" class="text-center text-muted py-3">Sin ventas registradas</td></tr>`;
            } else {
                topEl.innerHTML = sorted.map((p, i) => {
                    const rankClass = i === 0 ? "top1" : i === 1 ? "top2" : i === 2 ? "top3" : "";
                    return `<tr>
                        <td><span class="badge-rank ${rankClass}">${i + 1}</span></td>
                        <td>${esc(p.nombre)}</td>
                        <td class="text-end">${p.unidades}</td>
                        <td class="text-end fw-semibold">Bs ${p.ingresos.toFixed(2)}</td>
                    </tr>`;
                }).join("");
            }
        }

        const recientes = [...ventas].slice(0, 10);
        const recEl = document.getElementById("ventas-recientes-body");
        if (recEl) {
            if (recientes.length === 0) {
                recEl.innerHTML = `<tr><td colspan="4" class="text-center text-muted py-3">Sin ventas registradas</td></tr>`;
            } else {
                recEl.innerHTML = recientes.map(v => {
                    const branchId = v.agencia_id || v.branchId || v.sucursal_id;
                    const branch = branchMap.get(branchId);
                    const fecha = new Date(v.fecha).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" });
                    return `<tr>
                        <td><small>${fecha}</small></td>
                        <td>${esc(branch?.nombre || branchId)}</td>
                        <td>${esc(v.cliente_nombre || v.clientName || "Consumidor final")}</td>
                        <td class="text-end fw-semibold">Bs ${parseFloat(v.total).toFixed(2)}</td>
                    </tr>`;
                }).join("");
            }
        }
    }

    // ── Por Supermercado ─────────────────────────────────────────────────────
    function renderSupermercados() {
        const stats = new Map();
        for (const c of companies) {
            stats.set(c.id, { nombre: c.nombre, sucursales: new Set(), ventas: 0, ingresos: 0 });
        }
        for (const v of ventas) {
            const branchId = v.agencia_id || v.branchId || v.sucursal_id;
            const branch = branchMap.get(branchId);
            if (!branch) continue;
            const s = stats.get(branch.companyId);
            if (!s) continue;
            s.sucursales.add(branchId);
            s.ventas++;
            s.ingresos += parseFloat(v.total || 0);
        }

        const rows = [...stats.values()].sort((a, b) => b.ingresos - a.ingresos);
        const el = document.getElementById("tabla-supermercados-body");
        if (!el) return;

        if (rows.length === 0 || rows.every(r => r.ventas === 0)) {
            el.innerHTML = `<tr><td colspan="5" class="text-center text-muted py-4">Sin datos de ventas</td></tr>`;
            return;
        }

        el.innerHTML = rows.filter(r => r.ventas > 0).map(r => {
            const ticket = r.ventas ? r.ingresos / r.ventas : 0;
            return `<tr>
                <td class="fw-semibold">${esc(r.nombre)}</td>
                <td class="text-center"><span class="badge bg-secondary">${r.sucursales.size}</span></td>
                <td class="text-end">${r.ventas}</td>
                <td class="text-end fw-bold" style="color:#2a9d8f">Bs ${r.ingresos.toFixed(2)}</td>
                <td class="text-end text-muted">Bs ${ticket.toFixed(2)}</td>
            </tr>`;
        }).join("");
    }

    // ── Por Sucursal ─────────────────────────────────────────────────────────
    function renderSucursales(filtroCompanyId = "") {
        const stats = new Map();
        for (const v of ventas) {
            const branchId = v.agencia_id || v.branchId || v.sucursal_id;
            const branch = branchMap.get(branchId);
            if (!branch) continue;
            if (filtroCompanyId && branch.companyId !== filtroCompanyId) continue;
            const s = stats.get(branchId) || {
                nombre: branch.nombre,
                ciudad: branch.ciudad,
                companyNombre: branch.companyNombre,
                ventas: 0,
                ingresos: 0,
            };
            s.ventas++;
            s.ingresos += parseFloat(v.total || 0);
            stats.set(branchId, s);
        }

        const rows = [...stats.values()].sort((a, b) => b.ingresos - a.ingresos);
        const el = document.getElementById("tabla-sucursales-body");
        if (!el) return;

        if (rows.length === 0) {
            el.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-4">Sin datos de ventas</td></tr>`;
            return;
        }

        el.innerHTML = rows.map(r => {
            const ticket = r.ventas ? r.ingresos / r.ventas : 0;
            return `<tr>
                <td class="fw-semibold">${esc(r.nombre)}</td>
                <td><small class="text-muted">${esc(r.companyNombre)}</small></td>
                <td><small>${esc(r.ciudad)}</small></td>
                <td class="text-end"><span class="fw-semibold">${r.ventas}</span></td>
                <td class="text-end"><span class="fw-bold" style="color:#2a9d8f">Bs ${r.ingresos.toFixed(2)}</span></td>
                <td class="text-end text-muted">Bs ${ticket.toFixed(2)}</td>
            </tr>`;
        }).join("");
    }

    // ── Filtros ──────────────────────────────────────────────────────────────
    function configurarFiltros() {
        const sel = document.getElementById("filter-company-sucursal");
        if (sel) {
            sel.innerHTML = '<option value="">Todos los supermercados</option>' +
                companies.map(c => `<option value="${c.id}">${esc(c.nombre)}</option>`).join("");
            sel.addEventListener("change", e => renderSucursales(e.target.value));
        }
    }

    // ── Utils ─────────────────────────────────────────────────────────────────
    function setText(id, val) {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
    }

    function esc(str) {
        if (!str) return "";
        return String(str)
            .replace(/&/g, "&amp;").replace(/</g, "&lt;")
            .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

})();