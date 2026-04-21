import React, { useState } from 'react';
import { X, Save, RotateCcw, Activity, Shield } from 'lucide-react';
import './SettingsModal.css';

interface SettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
    apiUrl: string;
}

export const defaultCommands = `git add
git am
git archive
git bisect
git blame
git branch
git bundle
git checkout
git cherry-pick
git citool
git clean
git clone
git commit
git describe
git diff
git fetch
git format-patch
git gc
git grep
git gui
git init
git log
git merge
git mv
git notes
git pull
git push
git range-diff
git rebase
git reset
git restore
git revert
git rm
git shortlog
git show
git sparse-checkout
git stash
git status
git submodule
git switch
git tag
git worktree
git config
git fast-export
git fast-import
git unpack-file
git filter-repo
git pack-refs
git prune
git reflog
git remote
git repack
git replace
git server-info
gcloud compute instances
gcloud compute disks
gcloud compute networks
gcloud compute firewall-rules
gcloud storage cp
gcloud storage rm
gcloud storage ls
gcloud iam roles
gcloud iam service-accounts
gcloud kms
gcloud secrets versions
gcloud auth login
gcloud auth configure-docker
gcloud container clusters get-credentials
gcloud container clusters create
gcloud run deploy
gcloud sql instances
gcloud projects describe
bq query
bq mk
bq load
gsutil cp
gsutil mb
gsutil rm
gsutil rsync
mst start
mst stop
mst status
ibv_devinfo
ibstat
ibstatus
ibping
ibnetdiscover
ibswitches
ibhosts
ibnodes
iblinkinfo
smpquery
sminfo
saquery
mstflint
mlxfwmanager
mlnx_qos
ethtool -S
ethtool -i
ethtool -m
flint
ofed_info
show interfaces
show running-config
show vlan
show mac address-table
show ip route
show lldp neighbors
configure terminal
write memory
copy running-config startup-config
nvidia-smi
nvidia-smi dmon
nvidia-smi pmon
nvidia-smi topo
nvcc
nvidia-docker
nvidia-cuda-mps-control
dcgmi discovery
dcgmi dmon
dcgmi group
dcgmi policy
qm start
qm stop
qm reset
qm shutdown
qm suspend
qm resume
qm destroy
qm clone
qm template
qm set
qm config
qm monitor
qm list
pct start
pct stop
pct enter
pct exec
pct list
pct destroy
pct clone
pvesh get
pvesh set
pvesh create
pvecm status
pvecm add
pvecm nodes
pvenode status
pveceph install
pveceph init
pveceph mon create
pveceph osd create
vzdump
pveam update
pveam available
pveam download
k3s server
k3s agent
k3s kubectl
k3s check-config
k3s crictl
k3s ctr
k3s etcd-snapshot
crictl ps
crictl pods
crictl images
crictl logs
crictl exec
crictl start
ctr images
ctr containers
ctr run
ctr tasks
nerdctl run
nerdctl ps
nerdctl build
nerdctl compose
cilium status
cilium endpoint list
cilium bpf
cilium map
cilium service list
cilium policy
cilium monitor
cilium node list
cilium identity list
hubble status
hubble observe
hubble port-forward
kubeadm init
kubeadm join
kubeadm token
kubeadm config
kubectl cluster-info dump
kubectl get pods
kubectl get nodes
kubectl get svc
kubectl get ingress
kubectl get crd
kubectl get cm
kubectl get secrets
kubectl get namespaces
kubectl create deployment
kubectl apply -f
kubectl delete -k
kubectl exec -it
kubectl port-forward
kubectl logs -f
ollama serve
ollama pull
ollama rm
ollama cp
ollama run
ollama list
ollama show
ollama push
ollama create
huggingface-cli login
huggingface-cli download
huggingface-cli repo
huggingface-cli env
huggingface-cli scan-cache
transformers-cli env
accelerate config
accelerate launch
accelerate test
deepspeed
deepspeed --num_gpus
torchrun
python -m vllm.entrypoints.api_server
python -m vllm.entrypoints.openai.api_server
python -m whisper
whisper
bark
xtts
lm_eval
llama.cpp
llama-cli
llama-server
llama-quantize
comfyui
python main.py
litellm
lm-studio
vllm serve
xformers
triton
bitsandbytes
docker attach
docker build
docker commit
docker cp
docker create
docker diff
docker events
docker exec
docker export
docker history
docker images
docker import
docker info
docker inspect
docker kill
docker load
docker login
docker logout
docker logs
docker pause
docker port
docker ps
docker pull
docker push
docker rename
docker restart
docker rm
docker rmi
docker run
docker save
docker search
docker start
docker stats
docker stop
docker tag
docker top
docker unpause
docker update
docker version
docker wait
docker builder
docker buildx
docker compose
docker config
docker container
docker context
docker image
docker manifest
docker network
docker node
docker plugin
docker secret
docker service
docker stack
docker swarm
docker system
docker trust
docker volume
docker-compose
npm access
npm adduser
npm audit
npm bin
npm bugs
npm build
npm cache
npm ci
npm completion
npm config
npm dedupe
npm deprecate
npm dist-tag
npm docs
npm doctor
npm edit
npm explore
npm fund
npm help
npm help-search
npm hook
npm init
npm install
npm install-ci-test
npm install-test
npm link
npm logout
npm ls
npm org
npm outdate
npm owner
npm pack
npm ping
npm prefix
npm profile
npm prune
npm publish
npm rebuild
npm repo
npm restart
npm root
npm run
npm run-script
npm search
npm set
npm shrinkwrap
npm star
npm stars
npm start
npm stop
npm team
npm test
npm token
npm uninstall
npm unpublish
npm update
npm version
npm view
npm whoami
npx
yarn add
yarn audit
yarn autoclean
yarn bin
yarn build
yarn global
yarn install
yarn run
yarn test
yarn remove
yarn dev
pnpm install
pnpm add
pnpm run
pnpm build
pnpm test
pnpm remove
pnpm start
bun install
bun add
bun run
bun test
bun build
bunx
bun dev
python
python3
python2
pip install
pip download
pip uninstall
pip freeze
pip list
pip show
pip check
pip config
pip search
pip cache
pip wheel
pip hash
pip completion
pip debug
pip help
poetry add
poetry build
poetry check
poetry config
poetry export
poetry init
poetry install
poetry lock
poetry publish
poetry remove
poetry run
poetry search
poetry shell
poetry show
poetry update
poetry version
django-admin
manage.py
pytest
flake8
black
pylint
mypy
isort
tox
jupyter
ipython
uvicorn
gunicorn
fastapi
conda install
conda create
conda activate
conda env
conda list
conda remove
conda run
pyenv install
pyenv global
pyenv local
venv
virtualenv
source
.\\venv\\Scripts\\activate
aws s3
aws ec2
aws lambda
aws rds
aws ecs
aws eks
aws s3api
aws iam
aws kinesis
aws dynamodb
aws sns
aws sqs
aws cloudformation
aws cloudwatch
aws events
aws logs
aws kms
aws secretsmanager
aws route53
aws apigateway
aws apigatewayv2
aws ecr
aws glacier
aws sts
aws cognito-idp
aws cognito-identity
az login
az account
az group
az vm
az acr
az aks
az appservice
az webapp
az functionapp
az storage
az sql
az keyvault
az network
az ad
az role
az monitor
gh auth
gh alias
gh api
gh browse
gh codespace
gh completion
gh config
gh extension
gh gist
gh issue
gh label
gh pr
gh project
gh release
gh repo
gh run
gh search
gh secret
gh ssh-key
gh status
gh workflow
terraform init
terraform validate
terraform plan
terraform apply
terraform destroy
terraform console
terraform fmt
terraform force-unlock
terraform get
terraform graph
terraform import
terraform login
terraform logout
terraform output
terraform providers
terraform refresh
terraform show
terraform state
terraform taint
terraform untaint
terraform workspace
ls
cd
pwd
cat
echo
touch
mkdir
rmdir
rm
cp
mv
grep
find
awk
sed
head
tail
less
more
nano
vim
vi
emacs
chmod
chown
chgrp
ln
df
du
free
top
htop
ps
kill
killall
pkill
bg
fg
jobs
nohup
screen
tmux
history
clear
alias
unalias
export
env
set
unset
type
which
whereis
locate
updatedb
gzip
gunzip
bzip2
bunzip2
xz
unxz
tar
zip
unzip
wget
curl
ping
traceroute
netstat
ip
ifconfig
route
dig
nslookup
host
whois
ssh
scp
sftp
ftp
rsync
diff
cmp
comm
sort
uniq
wc
tr
cut
paste
join
split
egrep
fgrep
zgrep
zcat
zless
perl
ruby
php
go
rustc
cargo
java
javac
mvn
gradle
make
cmake
gcc
g++
clang
clang++
node
apt-get
apt
yum
dnf
zypper
pacman
apk
brew
choco
scoop
dpkg
rpm
snap
flatpak
nix-env
nix
macports
winget
systemctl
service
Stop-Process
taskkill
btop
glance
w
who
uptime
fdisk
mkfs
mount
umount
lsof
strace
dtrace
ltrace
perf
valgrind
gdb
ll
la
Get-ChildItem
Set-Location
Get-Location
Copy-Item
Move-Item
Remove-Item
Rename-Item
New-Item
Clear-Host
Get-Command
Get-Help
Get-Process
Get-Service
Start-Service
Stop-Service
Restart-Service
Get-Content
Set-Content
Add-Content
Out-File
Select-String
Write-Host
Write-Output
Invoke-WebRequest
Invoke-RestMethod
Test-Path
Test-Connection
Test-NetConnection
Get-NetAdapter
Get-NetIPAddress
Resolve-DnsName
Set-ExecutionPolicy
Get-ExecutionPolicy
dir
del
erase
copy
move
ren
md
rd
systeminfo
tasklist
ipconfig
tracert
arp
go build
go run
go test
go mod
go get
go install
go fmt
go vet
go doc
go env
go list
go tool
go clean
cargo build
cargo run
cargo test
cargo check
cargo clean
cargo doc
cargo new
cargo init
cargo add
cargo remove
cargo update
cargo publish
cargo clippy
cargo fmt
dotnet build
dotnet run
dotnet test
dotnet clean
dotnet restore
dotnet add
dotnet remove
dotnet format
dotnet new
dotnet pack
dotnet publish
dotnet tool
javap
javadoc
jar
jdb
jmap
jstack
jstat
mvn clean
mvn compile
mvn test
mvn package
mvn install
mvn deploy
gradle build
gradle clean
gradle test
gradle assemble
gradle run
vite
next
nuxt
svelte-kit
vue-cli-service
ng
angular
react-scripts
gatsby
webpack
rollup
esbuild
parcel
tsc
eslint
prettier
stylelint
tslint
jest
mocha
chai
cypress
playwright
puppeteer
storybook
rails
rake
bundle
gem
rspec
composer
artisan
phpunit
vagrant up
vagrant halt
vagrant provision
vagrant ssh
vagrant destroy
packer build
packer validate
ansible-playbook
ansible
puppet
chef
salt
minikube start
minikube stop
minikube status
kind create
kind delete
eksctl
kops
psql
pg_dump
mysql
mysqldump
sqlite3
mongo
mongod
mongosh
redis-cli
redis-server
memcached
nginx
apache2
httpd
wsl
wsl --install
wsl --update
wsl --shutdown
bq
gsutil
firebase
supabase
amplify
supabase start
supabase stop
netlify
vercel
journalctl -u
journalctl -f
journalctl -xe
dmesg -w
dmesg -T
lsof -i
lsof -p
strace -p
strace -c
tcpdump -i
tcpdump -w
tcpdump -n
ip link
ip addr
ip route
ip neigh
ip rule
ss -tulpn
ss -s
netstat -tulpn
nmap -sV
nmap -sC
nmap -p
nmap -A
traceroute
tracepath
mtr
arp -a
dig +short
dig -x
nc -zv
nc -l
iperf3 -c
iperf3 -s
telnet
ifstat
vnstat
nload
iftop
iotop
iostat
mpstat
vmstat
sar
pidstat
sysctl -p
sysctl -a
sysctl -w
modprobe
insmod
lsmod
rmmod
dmidecode
lspci -vv
lsusb
lsblk
blkid
fdisk -l
parted
mkfs.ext4
mkfs.xfs
mkfs.btrfs
btrfs subvolume
btrfs balance
mkswap
swapon
resize2fs
xfs_growfs
cryptsetup
mdadm
lvm
pvcreate
vgcreate
lvcreate
mount -a
mount -t
umount -f
zfs list
zfs create
zfs destroy
zfs snapshot
zpool status
zpool create
zpool iostat
redis-cli ping
redis-cli keys
redis-cli info
redis-cli flushall
redis-server
mongoexport
mongoimport
mongodump
mongorestore
psql -U
psql -c
pg_dumpall
pg_restore
createdb
dropdb
mysql -u
mysqladmin
cassandra
cqlsh
influx
influxdb
neo4j
rabbitmq-server
rabbitmqctl
kafka-topics.sh
kafka-console-producer.sh
kafka-console-consumer.sh
zookeeper-server-start.sh
python -m http.server
python -c
python -m json.tool
jq .
yq e
rg
fd
fzf
tmux new
tmux attach
tmux kill-session
screen -r
screen -S
ssh-keygen
ssh-copy-id
ssh-agent
ssh-add
gpg --gen-key
gpg --export
openssl req
openssl x509
openssl rsa
openssl s_client
curl -I
curl -O
curl -X POST
curl -X GET
curl -X PUT
curl -X DELETE
wget -c
wget -m
rsync -avz
rsync -P
tar -czvf
tar -xzvf
unzip -d
zip -r
chown -R
chmod -R
chgrp -R
pm2 start
pm2 stop
pm2 restart
pm2 logs
pm2 list
forever start
forever stop
ngrok http
ngrok tcp
flutter run
flutter build
flutter doctor
adb devices
adb shell
adb logcat
adb install
fastlane init
fastlane build
expo start
expo build
react-native run-android
react-native run-ios
pod install
pod update
clickhouse-client
cockroach sql
cockroach node
etcdctl get
etcdctl put
etcdctl del
mysql_secure_installation
hardhat compile
hardhat test
hardhat node
truffle compile
forge build
forge test
cast send
cast call
anvil
solc
blender -b
godot --headless
bat
eza
exa
zoxide
tshark
airmon-ng
airodump-ng
numactl
taskset
chroot
unshare
nsenter
iptables
nftables
firewall-cmd
ufw
fail2ban-client
snmpwalk
snmpget
powershell.exe
pwsh
wsl.exe
diskpart
sfc /scannow
dism
bcdedit
certbot
acme.sh
openssl genrsa
ffmpeg -i
ffprobe
imagemagick
convert
mogrify
optipng
jpegoptim
qemu-system-x86_64
qemu-img
virt-install
virsh list
virsh start
virsh destroy
salt-call
salt-minion
chef-client
puppet apply
hadoop fs
hdfs dfs
spark-submit
hive -e
pig -x
python -c
python3 -c
echo -e
echo
Get-NetTCPConnection
git add
git am
git archive
git bisect
git blame
git branch
git bundle
git checkout
git cherry-pick
git citool
git clean
git clone
git commit
git describe
git diff
git fetch
git format-patch
git gc
git grep
git gui
git init
git log
git merge
git mv
git notes
git pull
git push
git range-diff
git rebase
git reset
git restore
git revert
git rm
git shortlog
git show
git sparse-checkout
git stash
git status
git submodule
git switch
git tag
git worktree
git config
>
>>
|
&&
||`;

export default function SettingsModal({ isOpen, onClose, apiUrl }: SettingsModalProps) {
    const [commands, setCommands] = useState(defaultCommands);
    const [isActive, setIsActive] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [apiKeys, setApiKeys] = useState<Record<string, string>>({});
    
    // Direct Dashboard API Key Inputs (dual-save path)
    const [githubToken, setGithubToken] = useState('');
    const [julesKey, setJulesKey] = useState('');
    const [geminiKey, setGeminiKey] = useState('');
    
    // Dashboard Metrics
    const [tddCoverage, setTddCoverage] = useState(85);
    const [linterStrictness, setLinterStrictness] = useState("Maximum");
    const [verificationChecklist, setVerificationChecklist] = useState(`Zero Trust Methodology: Don't Trust, Verify. Agents cannot rely on their contextual memory to know what a file contains. Before modifying, reviewing, or testing any file, you must explicitly read the file contents from the workspace/filesystem.
No Assumption of Success: Antigravity cannot assume its code works. Jules cannot assume Antigravity covered edge cases. Everything must be validated via standard I/O testing or static analysis.
Scope Traceability: Every function written and every test created must contain a comment or reference linking it back to a specific requirement in the Master Scope.
Payload Integrity: All API endpoints must return a strictly typed JSON structure. No hardcoded credentials whatsoever.`);
    
    // Throttle / Swarm Config State
    const [activeTab, setActiveTab] = useState<'system'|'throttle'>('throttle'); // default to newer feature
    const [throttleWarn, setThrottleWarn] = useState(0.85);
    const [throttleSwitch, setThrottleSwitch] = useState(0.95);
    const [throttleCascade, setThrottleCascade] = useState("gemini-3.1-pro, gemini-thinking, gemini-3-flash, gemini-2.5-flash");

    React.useEffect(() => {
        if (isOpen) {
            fetch(`${apiUrl}/api/config/keys`)
                .then(r => r.json())
                .then(data => {
                    const keysObj: Record<string, string> = {};
                    data.forEach((row: { key: string; value: string }) => {
                        keysObj[row.key] = row.value;
                    });
                    setApiKeys(keysObj);
                })
                .catch((e) => { console.error('Failed to load api keys', e); });
                
            fetch(`${apiUrl}/api/settings/throttle`)
                .then(r => r.json())
                .then(data => {
                    if (data.warn) setThrottleWarn(data.warn);
                    if (data.switch) setThrottleSwitch(data.switch);
                    if (data.cascade) setThrottleCascade(data.cascade.join(', '));
                })
                .catch((e) => { console.error('Failed to load throttle settings', e); });
                
            fetch(`${apiUrl}/api/dashboard/metrics`)
                .then(r => r.json())
                .then(data => {
                    data.forEach((m: { key: string; value: string }) => {
                        if(m.key === 'TDD_MIN_COVERAGE') setTddCoverage(parseInt(m.value) || 85);
                        if(m.key === 'LINTER_STRICTNESS') setLinterStrictness(m.value || "Maximum");
                        if(m.key === 'VERIFICATION_CHECKLIST') setVerificationChecklist(m.value || "");
                    });
                })
                .catch(() => {});
        }
    }, [isOpen, apiUrl]);

    if (!isOpen) return null;

    const handleSave = async () => {
        if (!isActive) return;
        setIsSaving(true);
        try {
            await fetch(`${apiUrl}/api/settings/allow_list`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ payload: commands })
            });
            
            await fetch(`${apiUrl}/api/dashboard/metrics`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    'TDD_MIN_COVERAGE': tddCoverage.toString(),
                    'LINTER_STRICTNESS': linterStrictness,
                    'VERIFICATION_CHECKLIST': verificationChecklist
                })
            });
            
            const cascadeArray = throttleCascade.split(',').map(s => s.trim()).filter(Boolean);
            await fetch(`${apiUrl}/api/settings/throttle`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    warn: throttleWarn,
                    switch: throttleSwitch,
                    cascade: cascadeArray
                })
            });
            
            // Persist API keys directly via the dual-save endpoint.
            // Only sends non-empty values to avoid overwriting existing keys with blanks.
            const directKeyPayload: Record<string, string> = {};
            if (githubToken.trim()) directKeyPayload['github_pat'] = githubToken.trim();
            if (julesKey.trim()) directKeyPayload['jules_api_key'] = julesKey.trim();
            if (geminiKey.trim()) directKeyPayload['gemini_api_key'] = geminiKey.trim();
            
            if (Object.keys(directKeyPayload).length > 0) {
                await fetch(`${apiUrl}/api/config/keys/direct`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(directKeyPayload)
                });
            }

            // Show short indicator then close
            setTimeout(() => {
                setIsSaving(false);
                onClose();
            }, 600);
        } catch (e) {
            console.error("Failed to sync proxy payload", e);
            setIsSaving(false);
        }
    };

    const handleRestoreDefaults = () => {
        setCommands(defaultCommands);
    };

    return (
        <div className="modal-overlay">
            <div className="modal-content glass-panel" style={{ width: '600px', maxWidth: '90vw' }}>
                <div className="modal-header">
                    <h2><Activity size={18} /> Global System Settings</h2>
                    <button className="close-btn" onClick={onClose}><X size={18} /></button>
                </div>
                
                <div style={{ display: 'flex', borderBottom: '1px solid var(--border-color)', marginBottom: '16px', padding: '0 24px' }}>
                    <div 
                        onClick={() => setActiveTab('throttle')}
                        style={{ padding: '12px 16px', cursor: 'pointer', borderBottom: activeTab === 'throttle' ? '2px solid var(--primary-color)' : '2px solid transparent', color: activeTab === 'throttle' ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                        Swarm Limits & Routing
                    </div>
                    <div 
                        onClick={() => setActiveTab('system')}
                        style={{ padding: '12px 16px', cursor: 'pointer', borderBottom: activeTab === 'system' ? '2px solid var(--primary-color)' : '2px solid transparent', color: activeTab === 'system' ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                        Security & IDE Integrations
                    </div>
                </div>
                
                <div className="modal-body">
                    {activeTab === 'system' && (
                        <>
                            <div className="setting-row">
                        <div>
                            <label className="setting-title">Antigravity Hub Config Keys (Read-Only)</label>
                            <p className="setting-desc">Managed via the IDE's Single Source of Truth architecture.</p>
                        </div>
                        <div className="key-display-box" style={{ background: 'rgba(255,255,255,0.05)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-color)', minWidth: '280px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                                <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>autoContinue.geminiApiKey</span>
                                <span style={{ fontSize: '12px', color: 'var(--success)', fontFamily: 'monospace' }}>{apiKeys['autoContinue.geminiApiKey'] || 'Fetching...'}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                                <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>autoContinue.githubApiKey</span>
                                <span style={{ fontSize: '12px', color: 'var(--success)', fontFamily: 'monospace' }}>{apiKeys['autoContinue.githubApiKey'] || 'Fetching...'}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                                <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>autoContinue.julesApiKey</span>
                                <span style={{ fontSize: '12px', color: 'var(--success)', fontFamily: 'monospace' }}>{apiKeys['autoContinue.julesApiKey'] || 'Fetching...'}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>cline.apiKey</span>
                                <span style={{ fontSize: '12px', color: 'var(--success)', fontFamily: 'monospace' }}>{apiKeys['cline.apiKey'] || 'Fetching...'}</span>
                            </div>
                            <button 
                                onClick={() => {/* Usually Triggers vscode URI scheme but here tells user to cmd+, */ alert("Please open Google Antigravity and press Ctrl+, to securely modify these values in settings.json.")}} 
                                style={{ marginTop: '12px', width: '100%', background: 'transparent', border: '1px solid rgba(255,255,255,0.1)', color: 'var(--text-primary)', padding: '4px', cursor: 'pointer', borderRadius: '4px', fontSize: '11px' }}>
                                Edit Securely in IDE UI
                            </button>
                        </div>
                    </div>

                    {/* Direct Dashboard API Key Inputs */}
                    <div style={{ marginTop: '24px', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '16px' }}>
                        <div className="setting-row" style={{ flexDirection: 'column', gap: '8px' }}>
                            <div>
                                <label className="setting-title">GitHub API Key (Personal Access Token)</label>
                                <p className="setting-desc">Activates Jules Cloud Review &amp; imports user repositories.</p>
                            </div>
                            <input
                                type="password"
                                placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                                value={githubToken}
                                onChange={e => setGithubToken(e.target.value)}
                                className="settings-textarea"
                                style={{ width: '100%', padding: '10px 12px', height: '40px', background: 'rgba(255,255,255,0.05)', color: 'white', border: '1px solid var(--border-color)', borderRadius: '8px', fontFamily: 'monospace', fontSize: '13px' }}
                            />
                        </div>
                    </div>

                    <div style={{ marginTop: '16px', borderTop: '1px solid rgba(255,255,255,0.03)', paddingTop: '16px' }}>
                        <div className="setting-row" style={{ flexDirection: 'column', gap: '8px' }}>
                            <div>
                                <label className="setting-title">Jules API Key (REST Authentication)</label>
                                <p className="setting-desc">Required to natively spawn Jules directly via `https://jules.googleapis.com` without relying on indirect PR webhooks.</p>
                            </div>
                            <input
                                type="password"
                                placeholder="AIzaSy..."
                                value={julesKey}
                                onChange={e => setJulesKey(e.target.value)}
                                className="settings-textarea"
                                style={{ width: '100%', padding: '10px 12px', height: '40px', background: 'rgba(255,255,255,0.05)', color: 'white', border: '1px solid var(--border-color)', borderRadius: '8px', fontFamily: 'monospace', fontSize: '13px' }}
                            />
                        </div>
                    </div>

                    <div style={{ marginTop: '16px', borderTop: '1px solid rgba(255,255,255,0.03)', paddingTop: '16px' }}>
                        <div className="setting-row" style={{ flexDirection: 'column', gap: '8px' }}>
                            <div>
                                <label className="setting-title">Gemini API Key (Dashboard Chat &amp; Swarm Inference)</label>
                                <p className="setting-desc">Required to power the frontend "AI Architect" chat and general text-based Swarm iteration inferences.</p>
                            </div>
                            <input
                                type="password"
                                placeholder="AIzaSy..."
                                value={geminiKey}
                                onChange={e => setGeminiKey(e.target.value)}
                                className="settings-textarea"
                                style={{ width: '100%', padding: '10px 12px', height: '40px', background: 'rgba(255,255,255,0.05)', color: 'white', border: '1px solid var(--border-color)', borderRadius: '8px', fontFamily: 'monospace', fontSize: '13px' }}
                            />
                        </div>
                    </div>

                    {/* Dashboard Metrics / QA Limits */}
                    <div style={{ marginTop: '24px', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '16px' }}>
                        <div className="section-title"><Shield size={14} style={{display:'inline', marginRight:'6px'}}/> Swarm Execution Metrics</div>
                        <p className="setting-desc" style={{ marginBottom: '16px' }}>Hard limits enforced by Gemini API during Phase 7 PR handoffs.</p>
                        
                        <div className="setting-row">
                            <div style={{ width: '100%' }}>
                                <label className="setting-title">TDD Minimum Coverage ({tddCoverage}%)</label>
                                <input type="range" min="0" max="100" value={tddCoverage} onChange={e => setTddCoverage(parseInt(e.target.value))} style={{ width: '100%' }} />
                            </div>
                        </div>

                        <div className="setting-row">
                            <div style={{ width: '100%' }}>
                                <label className="setting-title">Linter Strictness</label>
                                <select value={linterStrictness} onChange={e => setLinterStrictness(e.target.value)} style={{ width: '100%', padding: '8px', background: 'rgba(255,255,255,0.05)', color: 'white', border: '1px solid var(--border-color)', borderRadius: '4px', marginTop: '4px' }}>
                                    <option value="Lenient">Lenient (Ignore Warnings)</option>
                                    <option value="Standard">Standard</option>
                                    <option value="Maximum">Maximum (Zero warnings, full types)</option>
                                </select>
                            </div>
                        </div>

                        <div className="setting-row">
                            <div style={{ width: '100%' }}>
                                <label className="setting-title">Global Verification Checklist</label>
                                <p className="setting-desc">One rule per line. Enforced natively by Jules.</p>
                                <textarea value={verificationChecklist} onChange={e => setVerificationChecklist(e.target.value)} className="settings-textarea" style={{ width: '100%', height: '80px', marginTop: '8px' }} />
                            </div>
                        </div>
                    </div>

                    <div className="setting-row" style={{ marginTop: '24px', paddingTop: '16px', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                        <div>
                            <label className="setting-title">Activate Unrestricted Allow List Enabler</label>
                            <p className="setting-desc">Injects comprehensive terminal command allow list bypassing Agent VM sandboxing.</p>
                        </div>
                        <label className="switch">
                            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
                            <span className="slider round"></span>
                        </label>
                    </div>

                    <div className="setting-editor" style={{ opacity: isActive ? 1 : 0.5, pointerEvents: isActive ? 'auto' : 'none' }}>
                        <div className="editor-header">
                            <span>Allow List Configuration ({commands.split('\\n').length} items)</span>
                            <button className="btn-restore" onClick={handleRestoreDefaults}>
                                <RotateCcw size={14} /> Restore Defaults
                            </button>
                        </div>
                        <textarea 
                            className="command-textarea"
                            value={commands}
                            onChange={(e) => setCommands(e.target.value)}
                            spellCheck={false}
                        />
                        <p className="helper-text">Add or remove commands above. One line per command.</p>
                    </div>
                        </>
                    )}

                    {activeTab === 'throttle' && (
                        <>
                            <div className="setting-row">
                                <div>
                                    <label className="setting-title">Google One Quota Warn Threshold</label>
                                    <p className="setting-desc">Triggers dashboard yellow glow when daily percentage is hit.</p>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                    <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{(throttleWarn * 100).toFixed(0)}%</span>
                                    <input 
                                        type="range" 
                                        min="0.1" max="1" step="0.05" 
                                        value={throttleWarn} 
                                        onChange={(e) => setThrottleWarn(parseFloat(e.target.value))} 
                                    />
                                </div>
                            </div>
                            <div className="setting-row">
                                <div>
                                    <label className="setting-title">Auto-Throttle Cascade Limit</label>
                                    <p className="setting-desc">Percentage when active model downgrades to cheaper tier.</p>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                    <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{(throttleSwitch * 100).toFixed(0)}%</span>
                                    <input 
                                        type="range" 
                                        min="0.1" max="1" step="0.05" 
                                        value={throttleSwitch} 
                                        onChange={(e) => setThrottleSwitch(parseFloat(e.target.value))} 
                                    />
                                </div>
                            </div>
                            <div className="setting-row">
                                <div style={{ width: '100%' }}>
                                    <label className="setting-title">Fallback Sequence (Comma Separated)</label>
                                    <p className="setting-desc">Order of models Swarm defaults to when caps are hit.</p>
                                    <input 
                                        type="text" 
                                        className="settings-textarea"
                                        style={{ width: '100%', padding: '8px', marginTop: '8px', height: '40px', background: 'rgba(255,255,255,0.05)', color: 'white', border: '1px solid var(--border-color)', borderRadius: '4px' }}
                                        value={throttleCascade} 
                                        onChange={(e) => setThrottleCascade(e.target.value)} 
                                    />
                                </div>
                            </div>
                        </>
                    )}
                </div>

                <div className="modal-footer">
                    <button className="btn-save" onClick={handleSave} disabled={isSaving}>
                        {isSaving ? <Activity className="animate-pulse" size={16} /> : <Save size={16} />}
                        {isSaving ? 'Synchronizing...' : 'Save & Sync Settings'}
                    </button>
                </div>
            </div>
        </div>
    );
}
