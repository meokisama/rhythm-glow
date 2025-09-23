import dgram from 'dgram';

class RCUController {
    constructor(rcuIp = '192.168.2.10', rcuPort = 1234) {
        this.rcuIp = rcuIp;
        this.rcuPort = rcuPort;
        this.client = dgram.createSocket('udp4');
    }

    _calculateCRC(data) {
        let crc = 0;
        for (let i = 0; i < data.length; i++) {
            crc += data[i];
        }
        return crc & 0xFFFF;
    }

    sendCommand(idAddress = 0x00000101, cmd1, cmd2, data = []) {
        const idBuffer = Buffer.alloc(4);
        idBuffer.writeUInt32LE(idAddress, 0);

        const len = 2 + 2 + data.length;
        const packetArray = [];

        packetArray.push(len & 0xFF);
        packetArray.push((len >> 8) & 0xFF);
        packetArray.push(cmd1);
        packetArray.push(cmd2);

        for (const byte of data) {
            packetArray.push(byte);
        }

        const crc = this._calculateCRC(packetArray);
        packetArray.push(crc & 0xFF);
        packetArray.push((crc >> 8) & 0xFF);

        const packetBuffer = Buffer.from(packetArray);
        const buffer = Buffer.concat([idBuffer, packetBuffer]);

        this.client.send(buffer, 0, buffer.length, this.rcuPort, this.rcuIp);
    }

    setGroupState(group, value) {
        this.sendCommand(0x00000101, 10, 62, [group, value]);
    }

    setMultipleGroupStates(groupSettings) {
        const data = [];
        for (const [group, value] of groupSettings) {
            data.push(group, value);
        }
        this.sendCommand(0x00000101, 10, 62, data);
    }

    close() {
        this.client.close();
    }
}

export default RCUController;