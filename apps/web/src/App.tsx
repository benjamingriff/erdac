import { useEffect, useState } from "react"
import type { Graph, ServerEvent } from "@erdac/core"

function App() {
  const [graph, setGraph] = useState<Graph | null>(null)
  const [status, setStatus] = useState("Loading graph...")

  useEffect(() => {
    let ignore = false

    async function loadGraph() {
      const response = await fetch("/graph")
      const data = (await response.json()) as Graph

      if (!ignore) {
        setGraph(data)
        setStatus("Connected")
      }
    }

    loadGraph().catch((error) => {
      console.error(error)
      setStatus("Failed to load graph")
    })

    const protocol = window.location.protocol === "https:" ? "wss" : "ws"
    const socket = new WebSocket(`${protocol}://${window.location.host}/ws`)

    socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data) as ServerEvent

      if (message.type === "graph:updated") {
        setGraph(message.graph)
        setStatus("Live update received")
      }

      if (message.type === "graph:error") {
        setStatus(`Server error: ${message.error}`)
      }
    })

    return () => {
      ignore = true
      socket.close()
    }
  }, [])

  return (
    <main className="app-shell">
      <header className="app-header">
        <div>
          <p className="eyebrow">ERDAC</p>
          <h1>Phase 0 Skeleton</h1>
        </div>
        <p>{status}</p>
      </header>

      {!graph ? (
        <p>Loading...</p>
      ) : (
        <section className="table-grid">
          {graph.tables.map((table) => (
            <article key={table.id} className="table-card">
              <h2>{table.name}</h2>
              <ul>
                {table.columns.map((column) => (
                  <li key={column.name}>
                    <strong>{column.name}</strong>: {column.type}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </section>
      )}

      {graph && (
        <section className="relationship-panel">
          <h2>Relationships</h2>
          <ul>
            {graph.relationships.map((edge) => (
              <li key={edge.id}>
                {edge.fromTable} {'->'} {edge.toTable}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}

export default App
