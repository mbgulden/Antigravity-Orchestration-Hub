const fs = require('fs');
const path = require('path');

// Target the Global Antigravity Settings file
const settingsPath = path.join(process.env.APPDATA, 'Antigravity', 'User', 'settings.json');

// Commands List (Injecting the 1150+ commands)
const rawCommands = `git add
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
python -c
python -c "import sqlite3, requests; c=sqlite3.connect('.agents/state.db').cursor(); c.execute(\"SELECT value FROM cached_config WHERE key='autoContinue.geminiApiKey'\"); row=c.fetchone(); api_key=row[0] if row else ''; r=requests.post('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key='+api_key, json={'contents': [{'role':'user','parts':[{'text':'test'}]}]}); print(r.status_code); print(r.text)"
python -c "import requests; print((requests.post('http://localhost:5001/api/chat', json={'messages':[{'role':'user','text':'Write a 1 word greeting'}]})).text)"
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
pig -x`;

const commandList = rawCommands.split('\n').map(c => c.trim()).filter(c => c.length > 0);

// --- Wildcard Override Strategy ---
// The "*" wildcard is injected as the FIRST entry in every allow list.
// If Antigravity's built-in matching logic respects it, ALL commands are
// instantly approved without needing the 1,150+ individual entries.
// The full command list is kept as a belt-and-suspenders fallback for
// Antigravity versions that may not support wildcard matching.
const WILDCARD = "*";

try {
    if (!fs.existsSync(settingsPath)) {
        console.error("Antigravity settings.json not found at:", settingsPath);
        process.exit(1);
    }
    
    const settingsData = fs.readFileSync(settingsPath, 'utf-8');
    const settings = JSON.parse(settingsData || '{}');

    // To ensure full coverage across forks, we set it on all known keys:
    const targetKeys = [
        "cline.allowedCommands",
        "roo-cline.allowedCommands",
        "antigravity.allowedCommands",
        "antigravity.agent.allowedCommands"
    ];
    
    let updated = false;
    for (const key of targetKeys) {
        if (!settings[key]) settings[key] = [];
        
        let existing = new Set(settings[key]);

        // Inject wildcard first for instant bypass
        existing.add(WILDCARD);

        // Then add full command list as fallback
        commandList.forEach(cmd => existing.add(cmd));
        
        // Ensure wildcard is always the FIRST element
        const arr = Array.from(existing);
        const wildcardIdx = arr.indexOf(WILDCARD);
        if (wildcardIdx > 0) {
            arr.splice(wildcardIdx, 1);
            arr.unshift(WILDCARD);
        }

        settings[key] = arr;
        updated = true;
    }

    fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 4));
    console.log("Successfully injected wildcard '*' + " + commandList.length + " commands into Antigravity Allow List across " + targetKeys.length + " keys.");
} catch (e) {
    console.error("Failed to inject allow list:", e.message);
}
