-- =========================================================
--  MySPA - Tablas del Dashboard (marketing, feedback, competencia, objetivos)
--  La API ejecuta este script cada vez que arranca (todo es IF NOT EXISTS / IGNORE),
--  así funciona igual en bases nuevas y en bases que ya existían.
-- =========================================================

-- Engagement: visitas a la web / app y duración de la sesión, e instalaciones de la app (PWA)
CREATE TABLE IF NOT EXISTS evento (
  idEvento          INT AUTO_INCREMENT PRIMARY KEY,
  tipo              ENUM('Visita','Instalacion') NOT NULL,
  plataforma        ENUM('Web','Movil') NOT NULL DEFAULT 'Web',
  fecha             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  duracionSegundos  INT NOT NULL DEFAULT 0
);

-- Feedback: reseña + encuesta de satisfacción (0-10 "¿nos recomendarías?") por servicio atendido
CREATE TABLE IF NOT EXISTS resena (
  idResena      INT AUTO_INCREMENT PRIMARY KEY,
  calificacion  TINYINT NOT NULL,            -- 1 a 5 estrellas
  recomendaria  TINYINT NOT NULL,            -- 0 a 10 (NPS)
  comentario    VARCHAR(500),
  fecha         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  idServicio    INT NOT NULL UNIQUE,
  FOREIGN KEY (idServicio) REFERENCES servicio(idServicio) ON DELETE CASCADE
);

-- Marketing: gasto en publicidad por canal y sus métricas de tráfico
CREATE TABLE IF NOT EXISTS gastoMarketing (
  idGasto       INT AUTO_INCREMENT PRIMARY KEY,
  canal         ENUM('Redes sociales','PPC','Display','Correo','Otro') NOT NULL,
  fecha         DATE NOT NULL,
  monto         DECIMAL(10,2) NOT NULL,
  impresiones   INT NOT NULL DEFAULT 0,
  clics         INT NOT NULL DEFAULT 0,
  conversiones  INT NOT NULL DEFAULT 0,
  descripcion   VARCHAR(150)
);

-- Competencia: datos estimados de otros spas para el análisis comparativo y la cuota de mercado
CREATE TABLE IF NOT EXISTS competidor (
  idCompetidor     INT AUTO_INCREMENT PRIMARY KEY,
  nombre           VARCHAR(80) NOT NULL,
  precioPromedio   DECIMAL(10,2) NOT NULL,
  calificacion     DECIMAL(2,1) NOT NULL,
  ventasMensuales  DECIMAL(12,2) NOT NULL,   -- estimación de ventas mensuales
  caracteristicas  VARCHAR(250)
);

-- Análisis DAFO
CREATE TABLE IF NOT EXISTS dafo (
  idDafo       INT AUTO_INCREMENT PRIMARY KEY,
  tipo         ENUM('Fortaleza','Debilidad','Oportunidad','Amenaza') NOT NULL,
  descripcion  VARCHAR(250) NOT NULL
);

-- Objetivos: meta de cada indicador del dashboard
CREATE TABLE IF NOT EXISTS objetivo (
  indicador  VARCHAR(40) PRIMARY KEY,
  meta       DECIMAL(12,2) NOT NULL
);

INSERT IGNORE INTO objetivo (indicador, meta) VALUES
('ventasMes', 50000),
('clientesNuevosMes', 20),
('tasaConversion', 80),
('tasaRetencion', 40),
('calificacion', 4.5),
('cuotaMercado', 15);
