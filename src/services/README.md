# Serviços V64

Integrações externas ficam isoladas nesta camada. Os módulos de interface devem
consumir funções daqui, sem executar consultas Supabase diretamente nos componentes.
