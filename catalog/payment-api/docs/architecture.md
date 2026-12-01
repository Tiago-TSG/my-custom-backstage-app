# Arquitetura

O `payment-api` recebe requisições do `checkout-web`, consulta o banco
`payments-db` e responde ao cliente.

| Componente | Papel |
|---|---|
| checkout-web | Envia o pedido de pagamento |
| payment-api | Valida e processa o pagamento |
| payments-db | Persiste o resultado |
