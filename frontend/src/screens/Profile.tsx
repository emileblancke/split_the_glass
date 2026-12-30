import { Link } from "@tanstack/react-router"
import { Camera, ChevronRight, Download, LogOut, Trophy } from "lucide-react"
import { useLogout, useMe, useSetPhoto } from "@/api/queries"
import { Avatar } from "@/components/Avatar"
import { DemoNote } from "@/components/DemoNote"
import { FormError, Loading } from "@/components/States"
import { TopBar } from "@/components/TopBar"
import { useInstall } from "@/lib/useInstall"

export function Profile() {
  const me = useMe()
  const setPhoto = useSetPhoto()
  const logout = useLogout()
  if (!me.data) return <Loading />
  return (
    <main className="screen">
      <TopBar title="Profiel" />
      <div className="card card--pad person">
        <Avatar user={me.data} large />
        <div>
          <h2>{me.data.name}</h2>
          <p>{me.data.email}</p>
        </div>
      </div>
      <FormError error={setPhoto.error} />
      <div className="buttons">
        <Link to="/profiel/foto" className="btn">
          <Camera aria-hidden />
          {me.data.photo_url ? "Andere foto" : "Profielfoto instellen"}
        </Link>
        {me.data.photo_url && (
          <button
            type="button"
            className="btn"
            disabled={setPhoto.isPending}
            onClick={() => setPhoto.mutate(null)}
          >
            Foto weghalen
          </button>
        )}
      </div>
      <Link to="/profiel/beste-splits" className="btn btn--forward">
        <Trophy aria-hidden />
        Mijn beste splits
        <ChevronRight aria-hidden />
      </Link>
      <Install />
      <DemoNote />
      <FormError error={logout.error} />
      <button
        type="button"
        className="btn"
        disabled={logout.isPending}
        onClick={() => logout.mutate({ everywhere: false })}
      >
        <LogOut aria-hidden />
        Uitloggen
      </button>
      <div className="aside">
        <p>Gsm kwijt? Log dan uit op al je toestellen.</p>
        <button
          type="button"
          className="btn btn--small btn--quiet btn--muted"
          disabled={logout.isPending}
          onClick={() => logout.mutate({ everywhere: true })}
        >
          Overal uitloggen
        </button>
        <Link to="/profiel/wissen" className="btn btn--small btn--quiet btn--muted">
          Account wissen
        </Link>
      </div>
    </main>
  )
}

function Install() {
  const { way, install } = useInstall()
  if (way === "installed") return null
  return (
    <section className="card card--pad" aria-labelledby="install">
      <h2 id="install">Zet de app op je gsm</h2>
      {way === "prompt" && (
        <>
          <p>Dan open je Split the Glass vanaf je beginscherm, op volledig scherm.</p>
          <button type="button" className="btn btn--primary" onClick={install}>
            <Download aria-hidden />
            Installeren
          </button>
        </>
      )}
      {way === "ios" && (
        <p>
          Tik in Safari op de deelknop en kies "Zet op beginscherm". Log daarna één keer
          in.
        </p>
      )}
      {way === "menu" && (
        <p>
          Open het menu van je browser en kies "App installeren" of "Toevoegen aan
          startscherm".
        </p>
      )}
    </section>
  )
}
