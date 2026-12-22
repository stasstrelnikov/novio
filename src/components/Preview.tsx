import { ArrowLeft, ArrowRight, Monitor, Play, RotateCw, Smartphone } from 'lucide-react'
import { useState } from 'react'
import type { Session } from '../data/types'
import { useStore } from '../store'
import { Button, IconButton } from './ui'

export function Preview({ session: s }: { session: Session }) {
  const [phone, setPhone] = useState(false)
  const [loads, setLoads] = useState(0)
  const startServer = useStore((state) => state.startServer)

  if (!s.preview) {
    return (
      <div className="pane-empty">
        <h2>Nothing is running in this worktree</h2>
        <p>Start the dev server to see this branch in the browser. It gets its own port, so other worktrees keep running.</p>
        <Button kind="primary" icon={<Play size={14} />} disabled={s.state === 'merged'} onClick={() => startServer(s.id)}>
          Start dev server
        </Button>
      </div>
    )
  }

  return (
    <div className="preview">
      <div className="preview-bar">
        <IconButton label="Back" disabled>
          <ArrowLeft size={15} />
        </IconButton>
        <IconButton label="Forward" disabled>
          <ArrowRight size={15} />
        </IconButton>
        <IconButton label="Reload" onClick={() => setLoads(loads + 1)}>
          <RotateCw size={14} />
        </IconButton>
        <span className="address">localhost:{s.preview.port}/orders</span>
        <IconButton label="Desktop width" aria-pressed={!phone} onClick={() => setPhone(false)}>
          <Monitor size={15} />
        </IconButton>
        <IconButton label="Phone width" aria-pressed={phone} onClick={() => setPhone(true)}>
          <Smartphone size={15} />
        </IconButton>
      </div>
      <div className="preview-stage" data-phone={phone || undefined}>
        <OrdersApp key={loads} filters={s.preview.filters} />
      </div>
    </div>
  )
}

const ORDERS = [
  ['PX-20418', 'Marlow & Finch', 'Leeds, GB', 'DHL', 'In transit', '£18.40'],
  ['PX-20417', 'Okafor Ceramics', 'Lagos, NG', 'FedEx', 'Booked', '£64.10'],
  ['PX-20415', 'Studio Hale', 'Austin, US', 'UPS', 'In transit', '£41.75'],
  ['PX-20411', 'Brisa Textiles', 'Porto, PT', 'DHL', 'Delivered', '£22.90'],
  ['PX-20409', 'Nakamura Paper', 'Kyoto, JP', 'FedEx', 'Held', '£57.30'],
  ['PX-20402', 'Fernweh Maps', 'Bremen, DE', 'DHL', 'Booked', '£16.20'],
  ['PX-20398', 'Lindqvist Audio', 'Malmö, SE', 'PostNord', 'Delivered', '£29.65'],
  ['PX-20391', 'Cedar Row Books', 'Galway, IE', 'An Post', 'Held', '£12.80'],
]

const SAVED: Record<string, (row: string[]) => boolean> = {
  'All orders': () => true,
  'Held today': (r) => r[4] === 'Held',
  'DHL in transit': (r) => r[3] === 'DHL' && r[4] === 'In transit',
}

/** Stand-in for the user's own app, so it deliberately ignores the window's theme. */
function OrdersApp({ filters }: { filters: boolean }) {
  const [active, setActive] = useState('All orders')
  const rows = ORDERS.filter(SAVED[active])
  return (
    <div className="demo">
      <header>
        <b>parcel</b>
        <span>Orders</span>
        <span>Shipments</span>
        <span>Returns</span>
      </header>
      <h3>Orders</h3>
      {filters ? (
        <div className="demo-tabs" role="tablist" aria-label="Saved filters">
          {Object.keys(SAVED).map((name) => (
            <button key={name} type="button" role="tab" aria-selected={name === active} onClick={() => setActive(name)}>
              {name}
            </button>
          ))}
        </div>
      ) : (
        <div className="demo-select">All statuses</div>
      )}
      <table>
        <thead>
          <tr>
            <th>Order</th>
            <th>Customer</th>
            <th className="wide">Destination</th>
            <th className="wide">Carrier</th>
            <th>Status</th>
            <th className="right">Cost</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]}>
              <td>{r[0]}</td>
              <td>{r[1]}</td>
              <td className="wide">{r[2]}</td>
              <td className="wide">{r[3]}</td>
              <td data-held={r[4] === 'Held' || undefined}>{r[4]}</td>
              <td className="right">{r[5]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
